# MediChain Server Deployment Guide

> **Purpose:** Step‑by‑step instructions to go from a fresh host to a running,
> production‑ready MediChain platform using Docker (local dev) or Kubernetes
> (real production).  All artefacts already exist in this repository; the guide
> strings them together in order.

---

## 1. Overview

MediChain is a monorepo with 5 workspaces:

| Workspace | Port | Purpose |
|-----------|------|---------|
| `backend` | 3001 | NestJS API (`/api/v1`) + Prisma ORM |
| `website` | 3000 | Next.js public storefront |
| `admin-portal` | 3002 | Next.js staff back‑office |
| `packages/*` | shared libs (`@medichain/*`) |
| `infra/docker/` | — | Compose + per‑app Dockerfiles |

The platform ships with:

- **PostgreSQL** (v17 Alpine, 256 MiB shared buffers)
- **Redis** (7 Alpine, rate‑limiting + outbox relay; commented out in compose by default)
- **OpenSearch** (single‑node, admin/admin credentials)
- **MinIO** (bitnamilegacy/minio:latest, S3‑compatible, minioadmin/credentials)
- **MailHog** (1025/8025, dev‑only SMTP)

All services are defined in `infra/docker/docker-compose.yml`.

---

## 2. Local development with Docker Compose

> This gets everything running on a developer laptop.  It assumes a native
> PostgreSQL is either absent or listening on a non‑standard port (the compose
> file publishes Docker Postgres on host **5434** to avoid the 5432 clash).

### 2.1 Spin up infrastructure

```bash
# From the repo root
docker compose -f infra/docker/docker-compose.yml up -d
```

Verify:

```bash
docker ps --format "{{.Names}}\t{{.Ports}}\t{{.Status}}"
```

Expected: `medichain-postgres` listening on `0.0.0.0:5434->5432/tcp`,
`medichain-redis`, `medichain-opensearch`, `medichain-minio`, `medichain-mailhog`.

### 2.2 Install node modules & generate Prisma client

```bash
npm install                              # root (turbo + workspaces)
cd backend && npm run db:generate         # creates ./node_modules/.prisma/client
```

### 2.3 Seed the database (development only)

The seed is **idempotent** and refuses to run when `NODE_ENV=production`.

```bash
cd backend && npm run db:seed            # creates 10 users, 1 org, 8 products, roles, etc.
```

All seeded users share the password defined by `SEED_ADMIN_PASSWORD`
(`.env` sets `MediChainDemo2026`).  The admin login UI walks 3‑step MFA for
staff accounts.

### 2.3 Start the apps

```bash
# Website (port 3000)
cd website && npm run dev

# Admin portal (port 3002)
cd admin-portal && npm run dev
```

Both apps proxy API calls to `http://localhost:3001/api/v1` (the backend).

### 2.4 Why host port 5434?

On many developer machines a native PostgreSQL install owns `0.0.0.0:5432`.  When
Docker also publishes `5432:5432`, TCP connections land on the native server and
authentication fails (`password authentication failed for user "medichain"`) even
though the Docker container is healthy.  Publishing on **5434** removes that
ambiguity entirely; the compose file already makes this change (see the commented
explanation in `docker-compose.yml`).

If you absolutely must use 5432, unset the process‑level `DATABASE_URL` before
running any Prisma command:

```powershell
# PowerShell
$env:DATABASE_URL = $null

# Bash
export DATABASE_URL=
```

---

## 3. Production deployment (Kubernetes)

> The repo includes `k8s/medichain-production.yaml` which defines every
> workload, service, and PVC needed for a minimal free‑tier deployment.  The
> manifest assumes the following container images exist (or are built as shown
> below).

### 3.1 Build and push container images

```bash
# Backend
docker build -f infra/docker/backend.Dockerfile -t medichain-backend:local .
docker tag medichain-backend:local ghcr.io/<your‑gh‑user>/medichain-backend:$(git rev-parse --short HEAD)
docker push ghcr.io/<your‑gh‑user>/medichain-backend:$(git rev-parse --short HEAD)

# Website
docker build -f infra/docker/website.Dockerfile -t medichain-website:local .
docker tag medichain-website:local ghcr.io/<your‑gh‑user>/medichain-website:$(git rev-parse --short HEAD)
docker push ghcr.io/<your‑gh‑user>/medichain-website:$(git rev-parse --short HEAD)

# Admin portal
docker build -f infra/docker/admin.Dockerfile -t medichain-admin-portal:local .
docker tag medichain-admin-portal:local ghcr.io/<your‑gh‑user>/medichain-admin-portal:$(git rev-parse --short HEAD)
docker push ghcr.io/<your‑gh‑user>/medichain-admin-portal:$(git rev-parse --short HEAD)
```

Each Dockerfile produces a minimal Alpine+Node image; the runtime stage
`npm prune --omit=dev` removes dev dependencies, and the final image has no
`node_modules` beyond what the Prisma client needs.

### 3.2 Apply the Kubernetes manifest

```bash
kubectl apply -f k8s/medichain-production.yaml
```

The manifest creates:

- **Namespace** `medichain`
- **ConfigMap** `medichain-config` populated from the `.env` vars (see §3.3)
- **PostgreSQL** deployment (service `db` on port 5432, 256 MiB shared buffers)
- **Redis** deployment (optional; commented out in compose, uncomment if you need it)
- **Backend** deployment with liveness/readiness probes, HPA (1‑5 pods, 60% CPU target)
- **Admin portal** and **Website** deployments with `HOSTNAME=0.0.0.0` so the published
  ports are reachable from outside the cluster
- **OpenSearch** single‑node deployment
- **MinIO** deployment (service on 9000/9001)
- **Mailpit** deployment (port 8025 for dev‑only SMTP preview)
- **Service** objects for ports 3000, 3001, 3002, 8025
- **HPA** and **PDB** for each workload

### 3.3 Environment configuration in K8s

The manifest expects a ConfigMap named `medichain-config` with keys matching
the `.env` file.  Create it from the local `.env`:

```bash
kubectl create configmap medichain-config \
  --from-env-file=backend/.env \
  -n medichain
```

Or, if you keep the env file as a literal YAML block in the manifest, edit the
`env` section of each deployment to reference it.

### 3.4 First‑admin MFA in production

After the stack is up and the backend migrations have run, the database will have
roles but **no users** (the seed is dev‑only).  To create the first administrator:

```bash
# From a pod shell or a local machine with kubectl
kubectl exec -it <backend-pod> -- \
  node -e "
    require('dotenv').config();
    const { PrismaClient } = require('@prisma/client');
    const argon2 = require('argon2');
    const prisma = new PrismaClient();
    (async () => {
      const email = 'admin@yourcompany.local';
      const password = 'SuperSecret123!';  // >=12 chars
      const pwHash = await argon2.hash(password, {
        type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1,
      });
      await prisma.user.create({
        data: { email, passwordHash, status: 'ACTIVE', emailVerifiedAt: new Date() },
      });
      await prisma.userRole.create({ data: { userId: (await prisma.user.findUnique({ where:{email} }).id ), roleId: (await prisma.role.findFirst({ where: { code: 'SUPER_ADMIN' } }).id ) } });
      console.log('First admin created:', email);
    })();
  "
```

After the first sign‑in, the admin portal’s 3‑step MFA flow will walk through
TOTP enrolment and recovery‑code display.

### 3.5 Free‑tier resource summary

| Component | Memory limit | CPU limit |
|-----------|-------------|-----------|
| PostgreSQL | 512 MiB (shared buffers 256 MiB) | 0.5 |
| Redis | 256 MiB (if uncommented) | 0.25 |
| Backend | 256 MiB | 0.5 |
| Admin portal | 256 MiB | 0.3 |
| Website | 256 MiB | 0.3 |
| OpenSearch | 512 MiB | 0.5 |
| MinIO | 256 MiB | 0.3 |

All chosen so the stack runs on a single cheap VM (AWS t3a.small, GCP e2‑micro,
Azure B1ms) or a local kind cluster.

### 3.6 Rolling updates / new version

```bash
# Example: roll out a new backend image
kubectl set image deployment/medichain-backend backend=ghcr.io/<org>/medichain-backend:v1.2.3

# Or via Helm if you have a chart
helm upgrade medichain ./helm/medi
```

The rollout will create new pods with the new image; old pods terminate gracefully
(tini handles SIGTERM, graceful‑shutdown hook in `main.ts`).

### 3.7 Observability (minimal)

- **Health endpoints:** `/health/live` and `/health/ready` on the backend
- **Prometheus metrics:** The backend exposes a `/metrics` endpoint via `prom-client`
  if you have a Prometheus scrape job; otherwise `kubectl port-forward <pod> 9464:9464`
  and scrape locally.
- **Structured logs:** pino JSON; forward to your log aggregator or view with
  `kubectl logs <pod>`.

### 3.8 Rollback

```bash
kubectl rollout undo deployment/medichain-backend
kubectl rollout undo deployment/medichain-admin-portal
kubectl rollout undo deployment/medichain-website
```

### 3.9 Local‑dev restart (same as §2.4)

```bash
docker compose -f infra/docker/docker-compose.yml down
docker compose -f infra/docker/docker-compose.yml up -d
cd website && npm run dev
cd admin-portal && npm run dev
cd backend && npm run start
```

---

## 4. CI / GitHub Actions

The repo includes `.github/workflows/ci.yml` which runs on every PR and push to
`main`.  The pipeline stages are:

1. **Lint** — ESLint on all workspaces
2. **Typecheck** — `tsc --noEmit` per workspace
3. **Build shared packages** — `npm run build:shared`
4. **Build each workspace** — backend, website, admin-portal
5. **Unit tests** — Jest (config per workspace)
6. **Docker build** — builds the three images and pushes to `ghcr.io`
7. **OpenAPI generation** — runs the NestJS script under `db:generate`

The CI yaml also has a `deploy` job (currently commented out) that would use
`kubectl` against a GKE/EKS cluster with workload identity.  Uncomment and add
your cloud credentials if you want CI to push to production automatically.

---

## 5. Appendix — Key scripts from package.json

```text
# Root
npm run db:migrate     # prisma migrate deploy (backend workspace)
npm run db:seed        # prisma db seed (backend workspace)
npm run create:admin   # ts-node prisma/create-admin.ts (backend workspace) — first‑admin bootstrap

# Backend
npm run db:generate    # prisma generate
npm run build          # nest build
npm run start          # node -r ./dist/infra/observability/tracing-preload.js dist/main.js

# Website
npm run dev            # next dev --port 3000
npm run build          # next build
npm run start          # next start --port 3000

# Admin portal
npm run dev            # next dev --port 3002
npm run build          # next build
npm run start          # next start --port 3002
```

---

*This guide is intended to live alongside `docs/WALKTHROUGH.md` and
`docs/FREE-TIER-DEPLOYMENT.md`.  All three documents together constitute the
complete onboarding, usage, and deployment story for MediChain.*