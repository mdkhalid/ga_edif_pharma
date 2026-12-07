# MediChain Walkthrough & App Guide

> **What this is:** A complete onboarding guide for the MediChain pharma
> distribution platform. It covers both the public-facing Website (port 3000)
> and the Admin Portal (port 3002), plus the backend API (port 3001). Each
> section lists a sample user with known credentials, explains features
> one‑by‑one, and shows how to log in.

---

## 1. Quick Start — Get the apps running

```bash
# From the repo root (monorepo)
npm install           # install all workspaces

# Start infra (Docker)
docker compose -f infra/docker/docker-compose.yml up -d

# Start the backend (port 3001) — this also generates Prisma client & runs seed
cd backend && npm run db:generate
cd backend && npm run db:seed          # runs only in dev; all users below
                          # get password = SEED_ADMIN_PASSWORD value

# Start the Website (port 3000)
cd website && npm run dev

# Start the Admin Portal (port 3002)
cd admin-portal && npm run dev
```

All URLs default to `http://localhost`. The backend serves under
`http://localhost:3001/api/v1`.

---

## 2. Sample Users — Known credentials for each app

The seed runs with `SEED_ADMIN_PASSWORD=MediChainDemo2026` (≥12 chars).  Every
user listed below has that password.  The seed is idempotent — running it again
is safe.

| App         | Email                                 | Role                     | Org (if any)          | MFA |
|-------------|---------------------------------------|--------------------------|-----------------------|-----|
| **Website** | `buyer.admin@citycare.local`          | BUYER_ADMIN              | CityCare Pharmacy     | No  |
| **Website** | `buyer@citycare.local`                | BUYER_USER               | CityCare Pharmacy     | No  |
| **Admin**   | `admin@sunrisepharma.local`           | TENANT_ADMIN             | Sunrise Pharma        | Yes |
| **Admin**   | `catalog@sunrisepharma.local`         | CATALOG_MANAGER          | Sunrise Pharma        | Yes |
| **Admin**   | `orders@sunrisepharma.local`          | ORDER_MANAGER            | Sunrise Pharma        | Yes |
| **Admin**   | `finance@sunrisepharma.local`         | FINANCE                  | Sunrise Pharma        | Yes |
| **Admin**   | `warehouse@sunrisepharma.local`       | WAREHOUSE_OPERATOR       | Sunrise Pharma        | Yes |
| **Admin**   | `support@sunrisepharma.local`         | SUPPORT                  | Sunrise Pharma        | Yes |
| **Admin**   | `sales@sunrisepharma.local`           | SALES_REP                | Sunrise Pharma        | Yes |
| **Platform**| `root@medichain.local`                | SUPER_ADMIN              | Global (no tenant)    | No  |

> **MFA:** Users with TOTP (`mfaEnabled = true` in DB) require a code on
> every sign‑in. The admin login UI walks through 3 steps:
> 1. **Password** — enter the known password  
> 2. **Enrol** — TOTP secret displayed (manual entry or QR), code confirmed  
> 3. **Code** — on subsequent sign‑ins, a TOTP or any of the recovery codes
>    redeems the MFA session

All passwords: `MediChainDemo2026`

---

## 3. Website Features (port 3000) — one‑by‑one

### Landing (`/`)
- Public page; no login required. Hero headline, value proposition, quick
  links to Register / Login.

### Auth (`/login`, `/register`, `/forgot-password`, `/reset-password`,
`/verify`)
- **Login** (3‑step MFA only for staff accounts; buyers are MFA‑exempt):
  1. Password screen — type any of the user passwords listed above
  2. *If staff role detected:* TOTP enrol screen — base32 secret + `otpauth://`
     URI shown; enter a 6‑digit code from authenticator app
  3. *Recovery codes* displayed **once** after enrol; store them offline
- **Register** — creates a new buyer account; OTP sent to (simulated) MailHog
- **Forgot password** — email‑initiated reset; OTP visible in MailHog if
  `AUTH_EXPOSE_OTP_IN_RESPONSE=true`
- **Verify** — email verification flow (bypassed in dev; user flag set after
  first sign‑in)

### App shell (`/(app)/layout.tsx`)
- Top navigation bar with: **Catalogue, Salt Search, Orders, Shipments,
  Returns, Support**. Username displayed on right; Sign out.

### Products (`/(app)/products`)
- Browse the demo catalogue. 8 products seeded (see section 4). Prices are
  per‑organisation; the demo org sees demo prices.

### Cart (`/(app)/cart`)
- Add/remove items from a persistent cart (Redis‑backed). Server component
  only; metadata preserved.

### Checkout (`/(app)/checkout`)
- Server‑component checkout screen. In dev, the order lands in the outbox and
  is visible in the admin portal (or via the `outbox_event` table). No real
  payment gateway is wired.

### Orders (`/(app)/orders`)
- Order history for the signed‑in buyer. Shows past orders with product
  details, status, and invoice links.

### Salt Search (`/(app)/salt-search`)
- Search API requires `salt:read` capability. Results carry per‑org pricing.

### Shipments (`/(app)/shipments`)
- Shipment tracking screen; data sourced from the outbox / inbound API.

### Returns (`/(app)/returns`)
- Start a return request for a past order. Admin portal sees and processes it.

### Support (`/(app)/support`)
- Submit a support ticket. Tied to the user’s organisation; admin can reply
  via the admin portal’s support page.

---

## 4. Admin Portal Features (port 3002) — one‑by‑one

The admin portal has a role‑aware sidebar: only the links for which the
signed‑in user holds the required capability are shown.  The full nav is:

`Dashboard, Onboarding, Catalogue, Schemes, Price lists, Pricing simulator,
Stock, Credit, Invoices, Payments, Prescriptions, Orders, Audit trail,
Reports, Returns, Logistics, Support, Jobs, Users & roles, Settings,
Notifications templates`

### Auth (`/(auth)/login`)
- **3‑step MFA state machine:**
  1. **Password** — type `MediChainDemo2026` for any seeded admin user
  2. **Enrol** — first sign‑in shows TOTP secret (base32) + `otpauth://` URI;
     enter a 6‑digit code from an authenticator app; recovery codes are
     displayed **once** and must be saved offline
  3. **Code** — on subsequent sign‑ins, TOTP or any recovery code redeems the
     session
- Users with `mfaEnabled = true` (all staff accounts) cannot skip this flow.
- Buyer‑role users (`BUYER_ADMIN`, `BUYER_USER`) are MFA‑exempt.

### Dashboard (`/(admin)/dashboard`)
- Banner with platform overview. 4 stat cards: **Organisations, Products,
  Users, Active Orders** (sample numbers from seeded data).
- Role‑filtered capability grid below the banner: each card corresponds to a
  capability (catalogue, orders, finance, warehouse, etc.) and only shows for
  users who hold that capability.

### Catalogue (`/(admin)/catalog`)
- Browse all products across all tenants. Search/filter by name, strength,
  status. Capability: `CATALOG_READ`.

### Schemes (`/(admin)/schemes`)
- Create / manage pricing schemes (e.g. volume discount, seasonal promo).
  Capability: `SCHEME_WRITE`.

### Price lists (`/(admin)/price-lists`)
- View / create price lists per organisation. Capability: `PRICING_READ`.

### Pricing simulator (`/(admin)/pricing`)
- Interactive simulator: pick a product, quantity, scheme; see the calculated
  price. Capability: `PRICING_READ`.

### Stock (`/(admin)/stock`)
- View stock levels per warehouse (`WH-MUM-01` is the seeded location).  Capability:
  `INVENTORY_READ`.

### Credit (`/(admin)/credit`)
- View credit accounts per organisation. Capability: `CREDIT_READ`.

### Invoices (`/(admin)/invoices`)
- List and export invoices for a tenant. Capability: `INVOICE_READ`.

### Payments (`/(admin)/payments`)
- View payment records per invoice. Capability: `PAYMENT_READ`.

### Prescriptions (`/(admin)/prescriptions`)
- Create / view prescriptions linked to orders. Capability: `PRESCRIPTION_READ`.

### Orders (`/(admin)/orders`)
- Full order management: search, filter by status, view details, assign to
  warehouse. Capability: `ORDER_READ`.

### Audit trail (`/(admin)/audit`)
- Read‑only audit log of all schema changes and data modifications. Capability:
  `AUDIT_READ`.

### Reports (`/(admin)/reports`)
- Generate reports on sales, inventory, revenue by period. Capability:
  `REPORT_READ`.

### Returns (`/(admin)/returns`)
- View and process return requests. Admin can approve/reject; restock or
  dispose of returned items. Capability: `RETURN_READ`.

### Logistics (`/(admin)/logistics`)
- View shipment & dispatch records. Capability: `LOGISTICS_READ`.

### Support (`/(admin)/support`)
- View and reply to support tickets. Assign to agents; change status. Capability:
  `SUPPORT_MANAGE`.

### Jobs (`/(admin)/jobs`)
- View and manage batch jobs (e.g. price‑list updates, OCR jobs). Capability:
  `JOB_MANAGE`.

### Users & roles (`/(admin)/users`)
- List users, filter by role, toggle MFA enrolment, reset passwords. Capability:
  `[USER_READ, ROLE_READ]`.

### Settings (`/(admin)/settings`)
- Platform‑wide settings: tenant code, currency, payment gateway, SMS transport.
  Capability: `SETTINGS_READ`.

### Notifications templates (`/(admin)/notifications/templates`)
- Create / edit email / SMS templates for order confirmations, shipping
  notifications, etc. Capability: `SETTINGS_READ`.

---

## 5. Mobile App (Expo) — quick overview

The mobile app (port is configured via `EXPO_PUBLIC_API_BASE_URL`) mirrors the
website buyer flow:

- **Home** — catalogue grid, salt search
- **Cart & Checkout** — same cart logic as web
- **Orders** — view own order history
- **Account** — profile screen, sign‑out

Sample mobile user: `sales@sunrisepharma.local` (SALES_REP).  Password:
`MediChainDemo2026`.  MFA is required for staff roles but not for `SALES_REP`.

> The mobile app is started with `npm run dev:mobile` from the root, which
> launches the Expo development server.  The API base URL defaults to
> `http://localhost:3001/api/v1`.

---

## 6. Server deployment step‑by‑step

> This guide produces a production‑ready container image and a minimal
> Kubernetes manifest.  It uses the existing Docker/K8s artifacts already in
> the repo.

### 6.1 Prerequisites

- Docker (v20.10+) and Docker Compose v2
- `kubectl` pointing at a Kubernetes cluster (kind, GKE, EKS, etc.)
- Helm (optional, for chart deployment)
- A `.env` file deployed into the runtime with the vars below

### 6.2 Environment variables (`.env` or Kubernetes ConfigMap)

```text
# Core
NODE_ENV=production
PORT=3001
DATABASE_URL=postgresql://medichain:medichain@db:5432/medichain?schema=public
ENCRYPTION_KEY=bGKdTRvMXcRaIBxP8CAtHPzBUhmEnSSPNOyckS2tE2g=   # 32‑byte base64; rotate per deployment
JWT_ACCESS_SECRET=replace-with-a-strong-32-byte-base64-value
JWT_ACCESS_TTL=15m
JWT_REFRESH_SECRET=replace-with-a-strong-64-byte-base64-value
JWT_REFRESH_TTL=30d
REDIS_URL=redis://redis:6379
OPENSEARCH_URL=http://opensearch:9200
OPENSEARCH_USERNAME=admin
OPENSEARCH_PASSWORD=admin
S3_ENDPOINT=http://minio:9000
S3_REGION=ap-south-1
S3_BUCKET=m
SMTP_HOST=mailhog
SMTP_PORT=1025
SMS_PROVIDER=console
CORS_ORIGINS=http://localhost:3000,http://localhost:3002

# Feature flags (free‑tier defaults)
FF_SEMANTIC_SEARCH=false
FF_PRESCRIPTION_OCR=false
FF_DEMAND_FORECAST=false
FF_DESCRIPTION_ENRICH=false

# Admin MFA
AUTH_EXPOSE_OTP_IN_RESPONSE=false    # true only for local dev debugging
```

> **Why 5434 in local dev, 5432 in production:** The compose file publishes
> Docker Postgres on host port **5434** to avoid colliding with a native
> PostgreSQL that often owns 5432 on developer machines.  In production the
> container’s internal port 5432 is reached via the service name `db` (or the
> container’s own IP).  The `DATABASE_URL` above uses `db:5432` for Kubernetes
> or `localhost:5434` for local Docker Compose.

### 6.3 Build and push the backend image

```bash
# From the repo root
docker build -f infra/docker/backend.Dockerfile -t medichain-backend:local .
docker tag medichain-backend:local ghcr.io/<your‑gh‑user>/medichain-backend:$(git rev-parse --short HEAD)
docker push ghcr.io/<your‑gh‑user>/medichain-backend:$(git rev-parse --short HEAD)
```

The Dockerfile is multi‑stage; the final `runtime` stage (Node 22 Alpine)
contains only the compiled output + Prisma client — no `node_modules`, no
dev dependencies.  The HEALTHCHECK pings `/health/live`.

### 6.4 Build and push the website image

```bash
docker build -f infra/docker/website.Dockerfile -t medichain-website:local .
docker tag medichain-website:local ghcr.io/<your‑gh‑user>/medichain-website:$(git rev-parse --short HEAD)
docker push ghcr.io/<your‑gh‑user>/medichain-website:$(git rev-parse --short HEAD)
```

Runtime exposes port 3000; the `HOSTNAME=0.0.0.0` env var (in the Dockerfile)
lets the Next.js standalone server bind to `0.0.0.0` so the published port
is reachable.

### 6.5 Build and push the admin‑portal image

```bash
docker build -f infra/docker/admin.Dockerfile -t medichain-admin-portal:local .
docker tag medichain-admin-portal:local ghcr.io/<your‑gh‑user>/medichain-admin-portal:$(git rev-parse --short HEAD)
docker push ghcr.io/<your‑gh‑user>/medichain-admin-portal:$(git rev-parse --short HEAD)
```

Port 3002; same `HOSTNAME=0.0.0.0` treatment.

### 6.6 Kubernetes manifests (production)

The repo ships `k8s/medichain-production.yaml` which defines:

- **Namespace** `medichain`
- **PostgreSQL** deployment (uses the `db:5432` service)
- **Redis** deployment (optional; uncomment the `redis` block in compose if needed)
- **Backend** deployment with `image: medichain/backend:latest` and
  `envFrom` from a `ConfigMap` seeded with the `.env` vars above
- **Admin portal** deployment with `image: medichain/admin-portal:latest`
- **Website** deployment with `image: medichain/website:latest`
- **OpenSearch** (standalone node)
- **Mailpit** for dev‑only SMTP
- **Service** objects for ports 3000, 3001, 3002, 8025
- **HPA** (horizontal pod autoscaler) for the backend (min 1, max 5, target 60% CPU)
- **PodDisruptionBudget** for each workload

Apply with:

```bash
kubectl apply -f k8s/medichain-production.yaml
```

### 6.7 Free‑tier resource limits

All deployments in the K8s manifest request ≤ 256 MiB memory and ≤ 0.5 CPU.
The PostgreSQL container is limited to 512 MiB shared buffers (`POSTGRES_SHARED_BUFFERS: '256MB'`).
These limits are chosen so the whole stack runs on a cheap VM (e.g. AWS t3a.small,
GCP e2‑micro, Azure B1ms) or a local kind cluster without hitting quota.

### 6.8 Observability (minimal)

- **Health checks:** `/health/live` (liveness) and `/health/ready` (readiness) on the backend.
- **Metrics:** `prom-client` exporter listens on the standard port; scrape via
  a `prometheus` deployment if you have one, otherwise `kubectl port-forward`
  the exporter port.
- **Logs:** Structured pino JSON; forward to your log aggregator (EFK, Loki, etc.)
  or view via `kubectl logs <pod>`.

### 6.9 MFA in production

- The first admin to sign in must complete the **3‑step MFA flow** (password → enrol → code).
- After enrol, every subsequent sign‑in requires a TOTP code or a recovery code.
- Recovery codes are generated **once** during enrol and stored encrypted at rest;
  they are **not** shown again. If all codes are lost, run the
  `npm run create:admin` script (see the new `create-admin.ts` seed) with a new password
  to reset the account, then re‑enrol MFA.

### 6.10 Rollback / update

```bash
# Pull new images & redeploy
kubectl set image deployment/medichain-backend backend=ghcr.io/<org>/medichain-backend:<new-tag>
kubectl set image deployment/medichain-admin-portal admin=ghcr.io/<org>/medichain-admin-portal:<new-tag>
kubectl set image deployment/medichain-website website=ghcr.io/<org>/medichain-website:<new-tag>

# Or via Helm
helm upgrade medichain ./helm/medi
```

### 6.11 One‑click local‑dev restart (the original `docker compose` command)

```bash
# From the repo root
docker compose -f infra/docker/docker-compose.yml down
docker compose -f infra/docker/docker-compose.yml up -d        # starts db, redis, minio, opensearch, mailhog
# then start the apps individually:
cd website  && npm run dev      # port 3000
cd admin-portal && npm run dev  # port 3002
cd backend  && npm run start     # port 3001 (or `npm run dev` for hot‑reload)
```

---

## 7. Frequently Asked Debugging Tips

| Problem                                 | Fix                                                              |
|-----------------------------------------|------------------------------------------------------------------|
| `password authentication failed for user "medichain"` | Make sure you’re hitting Docker’s Postgres, not a native PG on 5432. Use `docker compose` (host port 5434) or `db:5432` in K8s. |
| `Can't reach database server at 127.0.0.1:55433` | The process‑level `DATABASE_URL` is overriding `backend/.env`. Unset it: `$env:DATABASE_URL = $null` (PowerShell) or `export DATABASE_URL=` (bash) before running Prisma. |
| `PrismaClientInitializationError`         | Same as above — the Prisma CLI reads the process env, not just `.env`. |
| MFA enrol screen not showing             | Only staff roles (non‑buyer) get the 3‑step flow. BUYER_ADMIN/BUYER_USER skip it. |
| Recovery codes not displayed             | They are shown **once** after the enrol step. If you missed them, run `npm run create:admin` with a new password to reset the account, then re‑enrol. |
| `npm run dev` port conflict (3000/3002) | Only one `npm run dev` at a time. Kill any background node processes before starting the other app. |

---

*End of guide.  For questions or contributions, open an issue or PR against the
repository at `https://github.com/mdkhalid/ga_edif_pharma`.*