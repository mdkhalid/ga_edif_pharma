# Local Development Setup — Backend + Website + Admin + Mobile

Everything needed to run MediChain locally on one machine, plus fixes for the
common startup failures (including the 2026 Docker Hub MinIO removal).

---

## 1. Prerequisites

| Tool | Version | Why |
|---|---|---|
| Node.js | **22+** | workspace engines requirement |
| npm | 10+ | ships with Node 22 |
| Docker Desktop | any recent | Postgres, Redis, OpenSearch, MinIO, MailHog |
| Expo Go (phone app) **or** Android Studio | latest | to run the mobile app |
| Git Bash / PowerShell | — | commands below are PowerShell-compatible |

Check your versions:

```powershell
node -v        # must be v22.x or newer
docker -v
docker compose version
```

---

## 2. One-time setup

### 2.1 Install workspace dependencies

```powershell
npm install
```

> The backend's `postinstall` runs `prisma generate` automatically.

### 2.2 Configure environment files

**Backend** — `backend/.env` already exists in this repo (values match
`backend/.env.example`: Postgres on 5434, Redis on 6379, API on 3001).

> **Why 5434?** Docker's Postgres is published on host port **5434** so it
> cannot collide with a native PostgreSQL install (which usually owns 5432).
> When both bind 5432 the connection goes to the native server and fails with
> `password authentication failed for user "medichain"` even though the Docker
> container is healthy.
If you ever need to recreate it:

```powershell
Copy-Item backend\.env.example backend\.env
```

Useful optional edits in `backend/.env`:

- `SEED_ADMIN_PASSWORD=YourPassword123!` — choose the seeded admin's password
  yourself instead of a random one printed to the console.
- `SMTP_HOST=localhost` — route dev emails to MailHog instead of the log
  (MailHog listens on 1025).
- `AUTH_EXPOSE_OTP_IN_RESPONSE=true` — DEV ONLY: returns OTP codes in API
  responses so signup/verify/reset flows are driveable without reading emails.

**Mobile** — create `mobile/.env` (there is only a `.env.example` today):

```powershell
Copy-Item mobile\.env.example mobile\.env
```

The default `EXPO_PUBLIC_API_BASE_URL=http://localhost:3001/api/v1` works for
the iOS simulator and Expo web. **For an Android emulator** change it to:

```env
EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3001/api/v1
```

(`10.0.2.2` is how the Android emulator reaches the host machine. `localhost`
inside the emulator is the emulator itself. For a physical phone on the same
Wi-Fi, use your PC's LAN IP, e.g. `http://192.168.1.20:3001/api/v1`.)

> `EXPO_PUBLIC_*` values are inlined at build/start time — restart Metro after
> changing them.

### 2.3 Build shared packages, migrate and seed the database

```powershell
npm run build:shared    # shared-types + shared-utils, needed by everything
npm run db:migrate      # prisma migrate deploy against localhost:5434
npm run db:seed         # creates demo tenant, catalogue, users
```

The seed prints the generated admin password **once** — save it (unless you set
`SEED_ADMIN_PASSWORD` in 2.2 first).

> Run `npm run build:shared` again after pulling changes to `packages/*`, and
> `npm run api-client:generate` after any backend API contract change.

---

## 3. Every day: start everything

### 3.1 Infrastructure (Docker) — terminal 1

```powershell
docker compose -f infra/docker/docker-compose.yml up -d
docker ps   # wait until medichain-postgres shows "healthy"
```

First run also pulls ~2.5 GB of images; the repo's compose pins
`bitnamilegacy/minio` — see [§6.1](#61-minio-image-pull-fails-pull-access-denied)
if you're on a fresh clone and MinIO won't pull.

### 3.2 Backend + website + admin — terminal 2

```powershell
npm run dev
```

Turborepo runs all three concurrently:

| Service | URL |
|---|---|
| Customer website | http://localhost:3000 |
| Backend API | http://localhost:3001/api/v1 |
| Swagger UI | http://localhost:3001/docs |
| Admin portal | http://localhost:3002 |
| MailHog (dev email inbox) | http://localhost:8025 |
| MinIO console (`minioadmin`/`minioadmin`) | http://localhost:9001 |
| OpenSearch Dashboards | http://localhost:5601 |

Run just one app instead:

```powershell
npm run dev --workspace=@medichain/backend
npm run dev --workspace=@medichain/website
npm run dev --workspace=@medichain/admin-portal
```

### 3.3 Mobile — terminal 3 (separate, Metro is not a Next dev server)

```powershell
npm run dev:mobile
```

Then in the Expo prompt:

- **`a`** — Android emulator
- **`i`** — iOS simulator (macOS only)
- **scan the QR code** — Expo Go on a physical phone

The backend (3.2) must be running first — the mobile login screen talks to it.

---

## 4. Stop / reset

```powershell
docker compose -f infra/docker/docker-compose.yml down          # stop, keep data
docker compose -f infra/docker/docker-compose.yml down -v       # stop, wipe volumes
docker compose -f infra/docker/docker-compose.yml ps            # status
docker logs medichain-backend-name-here --tail 50               # logs (per container name)
npm run db:reset                                                # drop + re-migrate + re-seed
```

Container names: `medichain-postgres`, `medichain-redis`, `medichain-opensearch`,
`medichain-opensearch-dashboards`, `medichain-minio`, `medichain-mailhog`.

---

## 5. Typical first-run order (copy-paste)

```powershell
npm install
Copy-Item mobile\.env.example mobile\.env
npm run build:shared
docker compose -f infra/docker/docker-compose.yml up -d
# wait for "healthy" on postgres, then:
npm run db:migrate
npm run db:seed
npm run dev          # terminal 2
npm run dev:mobile   # terminal 3
```

---

## 6. Troubleshooting

### 6.1 MinIO image pull fails ("pull access denied for minio/minio")

**Symptom:**

```
Error response from daemon: pull access denied for minio/minio,
repository does not exist or may require 'docker login'
```

**Cause (verified 2026-12-07):** MinIO **deleted** the `minio/minio` repository
from Docker Hub (the Hub API returns 404) and now blocks anonymous pulls of
`quay.io/minio/minio` (401) too. No Docker Hub login fixes this — the images
no longer exist publicly. Everything else in the compose file pulls fine.

**Fix (already applied in `infra/docker/docker-compose.yml`):**

```yaml
minio:
  image: bitnamilegacy/minio:latest   # Bitnami's frozen archive — public on Docker Hub
  user: root                          # Bitnami images run as uid 1001; a fresh
  ...                                 # volume is root-owned and would crash-loop otherwise
```

`bitnamilegacy/minio` is the same MinIO server, frozen by Bitnami — fine for
local development, not for production. Keep `user: root` or the container will
die with `FATAL Unable to initialize backend: file access denied` and restart
forever.

**Docker Hub rate limiting note:** if multiple images fail with
"pull access denied"/"toomanyrequests" but exist, you hit the anonymous pull
limit. Create a free account at hub.docker.com, then `docker login`, and retry.

### 6.2 A single image pull was interrupted

```
✘ Image opensearchproject/opensearch:2.17.1   Interrupted
```

Interrupted pulls cascade: compose aborts the rest when one fails. Pull the
failing images individually and re-run compose:

```powershell
docker pull postgres:17-alpine
docker pull redis:7-alpine
docker pull opensearchproject/opensearch:2.17.1
docker pull opensearchproject/opensearch-dashboards:2.17.1
docker pull bitnamilegacy/minio:latest
docker pull mailhog/mailhog:latest
docker compose -f infra/docker/docker-compose.yml up -d
```

### 6.3 Backend won't boot

- **`DATABASE_URL` connection refused** → Postgres container isn't up or isn't
  healthy yet. `docker ps`, then `docker logs medichain-postgres`.
- **Migration missing** → run `npm run db:migrate` (needs step 2.3 order).
- **Port 3001 in use** → `netstat -ano | findstr :3001`, kill the process or
  change `PORT` in `backend/.env` (then update the clients' API base URLs).

### 6.4 Website/admin can't reach the API

CORS is pinned in `backend/.env`:

```env
CORS_ORIGINS=http://localhost:3000,http://localhost:3002
```

Access the clients only via those exact origins (no `127.0.0.1` instead of
`localhost` unless you add it to the list).

### 6.5 Mobile can't log in

- Backend running? http://localhost:3001/api/v1 must answer.
- Android emulator → `10.0.2.2` not `localhost` (see 2.2), then restart Metro.
- Physical phone → PC's LAN IP, same Wi-Fi, Windows Firewall must allow
  Node/your network profile.
- Changed `mobile/.env`? Metro caches env at startup — stop and re-run
  `npm run dev:mobile`.

### 6.6 Ports overview (conflicts)

| Port | Service |
|---|---|
| 3000 | website |
| 3001 | backend API |
| 3002 | admin portal |
| 5434 | Postgres (Docker) |
| 6379 | Redis |
| 9000 / 9001 | MinIO API / console |
| 9200 | OpenSearch |
| 5601 | OpenSearch Dashboards |
| 8025 / 1025 | MailHog UI / SMTP |
| 8081 | Metro (Expo) |

Find what's blocking a port: `netstat -ano | findstr :<port>`

### 6.7 Fresh-clone checklist

If nothing works after cloning on a new machine, run these in order — each
depends on the previous:

1. `docker compose -f infra/docker/docker-compose.yml up -d`
2. `npm install`
3. `npm run build:shared`
4. `npm run db:migrate`
5. `npm run db:seed`
6. `npm run dev`
7. `npm run dev:mobile`
