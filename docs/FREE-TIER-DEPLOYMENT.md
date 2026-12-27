# MediChain Self-Hosted Deployment Guide
# ==========================================
# Architecture: Docker Compose (local dev) + Kubernetes (production)
# Target: Free-tier resources, on-premises or cheap VM hosting
# --------------------------------------------------------
# Prerequisites: Docker, Docker Compose, kubectl, Kubernetes cluster
# Estimated cost: $0 - $20/month (free tiers + cheap VM)
# --------------------------------------------------------

# TABLE OF CONTENTS
# 1. Quick Start (Docker Compose - 5 minutes)
# 2. Production Kubernetes (step-by-step)
# 3. Required Credentials & Secrets
# 4. Free-Tier Resource Limits
# 5. Feature Configuration for Free Tier
# 6. Migration & Updates
# 7. Monitoring & Logging
# 8. Live Free-Tier Test (Render + Vercel + Neon)

# ========================================================
# 1. QUICK START - Docker Compose (Local Development)
# ========================================================

## Step 1: Generate required secrets
# These are one-time values, never change lightly
# ENCRYPTION_KEY: Used for AES-256-GCM column encryption at rest
# JWT_ACCESS_SECRET / JWT_REFRESH_SECRET: Used for JWT token signing

# Run once:
#   ENCRYPTION_KEY=$(openssl base64 -w0 32)
#   JWT_ACCESS_SECRET=$(openssl rand -hex 32)
#   JWT_REFRESH_SECRET=$(openssl rand -hex 32)

# Example values (replace with your own):
#   ENCRYPTION_KEY=LyCfY2hhbmdlci13ZWJkX3JlcXVlc3Rfa2V5
#   JWT_ACCESS_SECRET=a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6
#   JWT_REFRESH_SECRET=z9y8x7w6v5u4t3s2r1q0p9o8n7m6l5k4j3

## Step 2: Copy and configure .env
#   cp backend/.env.example backend/.env
#   # Edit backend/.env with your values:
#   #   DATABASE_URL=postgresql://medichain:medichain@localhost:5432/medichain?schema=public
#   #   ENCRYPTION_KEY=YourGeneratedKey
#   #   JWT_ACCESS_SECRET=YourJwtSecret
#   #   JWT_REFRESH_SECRET=YourRefreshSecret
#   #   REDIS_URL=  # leave empty for no cache
#   #   SMTP_HOST=  # leave empty for log-only email
#   #   SMS_PROVIDER=console  # OTP in API response body

## Step 3: Start the stack
#   docker compose up -d

## Step 3: Wait for services to start
#   docker compose ps
#   # Wait until all services show "healthy" or "up"

## Step 4: Access the application
#   # Website:        http://localhost:3000
#   # API:            http://localhost:3001
#   # Admin Portal:   http://localhost:3002
#   # Mailpit:        http://localhost:8025  (email preview)

## Step 5: Initial setup
#   # 1. Run database migrations:
#      docker exec medichain-backend npx prisma migrate reset --accept-data-loss
#      # Or: docker compose exec backend npx prisma migrate deploy
#
#   # 2. Seed the database:
#      docker compose exec backend npm run db:seed
#      # Follow prompts, set admin password
#
#   # 3. Create admin user:
#      # The seed script creates the first admin account
#      # Login at: http://localhost:3002
#      # Default: admin@sunrisepharma.local / (your seeded password)

# ========================================================
# 2. PRODUCTION KUBERNETES DEPLOYMENT
# ========================================================

## Prerequisites
#   - Kubernetes cluster (even Minikube or kind counts)
#   - kubectl configured
#   - kubectl create namespace medichain
#
#   # Create secrets FIRST (before any other manifest):
#   kubectl create secret generic medichain-secrets \
#     --from-literal=encryption-key=$(openssl base64 -w0 32) \
#     --from-literal=jwt-access-secret=$(openssl rand -hex 32) \
#     --from-literal=jwt-refresh-secret=$(openssl rand -hex 32)
#
#   # Then apply manifests in order:
#   kubectl apply -f k8s/medichain-production.yaml
#
## Manifest Order & Dependencies
#
#   1. Namespace medichain              (already created)
#   2. Secret medichain-secrets         (encryption + JWT keys)
#   3. PostgreSQL Deployment + Service    (db - stateful, 1 replica)
#   4. Backend Deployment + Service       (api - 1 replica)
#   5. Admin Portal Deployment + Service  (admin - 1 replica)
#   6. Website Deployment + Service       (buyer-facing - 1 replica)
#   # 6b. Redis Deployment + Service      (optional, uncomment in yaml)
#   # 6c. Mailpit Deployment              (optional, for email preview)
#
## Resource Estimation (Free Tier)
#
#   Component           | Memory CPU    | Storage
#   ------------------- | -----------   | -------
#   PostgreSQL (db)     | 512Mi / 500m  | 1Gi
#   Backend (api)     | 512Mi / 500m  | ephemeral
#   Admin Portal        | 512Mi / 500m  | ephemeral
#   Website             | 512Mi / 500m  | ephemeral
#   Redis (optional)    | 256Mi / 250m  | 1Gi
#
#   Total approximate: 2GiB RAM, 2 CPU cores
#   This runs on: Google Cloud free tier, AWS t3a.nano,
#   Azure B1s, or on-premises hardware
#
## Kubernetes Resource Limits Explained
#
#   - Limits: Maximum resources the container can use
#     (prevents one service from consuming all cluster RAM)
#
#   - Requests: Minimum resources guaranteed (scheduler placement)
#     - Below minimum, pod won't schedule
#
#   Free-tier tip: Set requests low, limits moderate.
#   The scheduler will place pods based on requests,
#   but limits prevent OOM kills.
#
## Persistent Volumes Note
#
#   PostgreSQL data is persisted via PVC (1Gi in the manifest).
#   For production, increase to 5-10Gi minimum.
#   Redis data (if used) similarly needs persistence.
#   Other services (backend, admin, website) are stateless -
#   they use ephemeral storage only.
#
# ========================================================
# 3. REQUIRED CREDENTIALS & SETUP STEPS
# ========================================================
#
# 3.1 Generate & Store Secrets (ONCE)
#
#   # Generate (run once, store securely):
#   ENCRYPTION_KEY=$(openssl base64 -w0 32)
#   # Store in password manager, not in repo!
#   
#   # Generate JWT secrets:
#   JWT_ACCESS_SECRET=$(openssl rand -hex 32)
#   JWT_REFRESH_SECRET=$(openssl rand -hex 32)
#
#   # Create Kubernetes secret:
#   kubectl create secret generic medichain-secrets \
#     --from-literal=encryption-key="$ENCRYPTION_KEY" \
#     --from-literal=jwt-access-secret="$JWT_ACCESS_SECRET" \
#     --from-literal=jwt-refresh-secret="$JWT_REFRESH_SECRET"
#
#   # Alternative: Use External Secrets Operator (ESO)
#   # or mount from Docker secrets / cloud KMS
#
# 3.2 Database Setup
#
#   # The PostgreSQL manifest creates:
#   #   - Database: medichain
#   #   - User: medichain / password: medichain
#   #   - 1Gi storage (increase for production)
#
#   # Initialize schema:
#   kubectl exec deployment/db -- \
#     psql -U medichain -d medichain -f /docker-entrypoint-initdb.d/ 
#   # Or: Apply Prisma migrations:
#   kubectl exec deployment/backend -- npx prisma migrate deploy
#
# 3.3 First Login
#
#   # The db seed creates:
#   #   - Tenant: "Sunrise Pharma" (or your code)
#   #   - Admin user: admin@sunrisepharma.local
#   #   - Default password: (what you set during seed)
#
#   # Login at: https://<your-domain>/login
#   # Or at http://localhost:3002 with admin portal
#
#   # Change password immediately after first login
#
# 3.4 Optional: Add Redis for Rate Limiting
#
#   # Uncomment Redis deployment in k8s yaml
#   # Set REDIS_URL in backend env to: redis://redis:6379
#   # Benefits: Rate limits persisted, session caching, outbox retry
#   # Free tier: Redis Cloud 10MB tier, or minimal on-prem instance
#
# 3.5 Optional: Enable Real SMTP
#
#   # Set SMTP_HOST in backend ConfigMap/Secret
#   #   e.g., SMTP_HOST=smtp.gmail.com
#   #   e.g., SMTP_USER=your-email@gmail.com
#   #   e.g., SMTP_PASSWORD=your-app-password
#   #   Port 587 or 465
#   #   Test at http://localhost:8025 (Mailpit)
#
#   # Without SMTP: All emails go to structured log only
#   #   View at http://localhost:8025 (Mailpit) or docker logs
#
# ========================================================
# 4. FREE-TIER RESOURCE LIMIT GUIDE
# ========================================================
#
#   Recommended Minimum Configuration:
#
#   Service          | CPU Request | CPU Limit | Memory Request | Memory Limit
#   ----------------   | ----------- | --------- | ------------ | ------------
#   PostgreSQL       | 250m        | 500m      | 256Mi        | 512Mi
#   Backend API      | 250m        | 500m      | 256Mi        | 512Mi
#   Admin Portal     | 250m        | 500m      | 256Mi        | 512Mi
#   Website          | 250m        | 500m      | 256Mi        | 512Mi
#   Redis (opt.)     | 125m        | 250m      | 128Mi        | 256Mi
#
#   Total approximate: 1.25 CPU cores, 1.5GiB RAM
#
#   Platforms that fit this:
#   - Google Cloud Kubernetes Engine (GKE) - f1-micro equivalent
#   - Amazon EKS - t3a.nano (1 vCPU, 0.5GiB RAM) - but need 2 nodes
#   - Azure AKS - B1s series
#   - On-premises: Any VM with 2GiB RAM + 1 CPU
#   - Minikube / kind on laptop (uses your machine resources)
#
#   What works on each:
#   - GKE free tier: f1-micro (1 vCPU, 0.6GiB) - tight but possible
#   - AWS free tier: t3a.nano (0.5 vCPU, 0.5GiB) - too small for all services
  #   Recommendation: Use GKE or on-prem, or run 2-node cluster
#
#   What DOESN'T work:
#   - Single t3a.nano with all 4 services + PostgreSQL + Redis
#   - Minikube with < 4GiB RAM total (struggles with PostgreSQL)
#
# ========================================================
# 5. FEATURE CONFIGURATION FOR FREE TIER
# ========================================================
#
# Edit these in the backend ConfigMap or k8s env:
#
#   # Database & Search
#   SEARCH_USE_OPENSEARCH: "false"  # Use PostgreSQL FTS + pg_trgm instead
#   
#   # Redis (enable rate limiting, disable if no Redis)
#   REDIS_URL: "redis://redis:6379"  # or "" to disable
#
#   # Email (log-only vs real SMTP)
#   SMTP_HOST: ""  # empty = emails to structured log only
#   
#   # SMS (console = OTP in API response, no external provider)
#   SMS_PROVIDER: console
#
#   # AI / ML (keep disabled initially)
#   AI_ENABLED: "false"
#   AI_FEATURES__PRESCRIPTION_OCR: "false"
#   AI_FEATURES__SEMANTIC_SEARCH: "false"
#   AI_FEATURES__DEMAND_FORECAST: "false"
#   AI_FEATURES__DESCRIPTION_ENRICH: "false"
#
#   # Feature flags (platform-level, stored in DB)
#   FF_MOBILE_APP_ENABLED: "true"
#   FF_ONLINE_PAYMENTS_ENABLED: "false"
#   FF_CREDIT_ORDERS_ENABLED: "true"
#   FF_MULTI_WAREHOUSE: "false"
#   FF_SALT_SMART_SUGGEST: "true"
#
#   # CORS (adjust for your domain(s))
#   CORS_ORIGINS: "http://localhost:3000,http://localhost:3002"
#
# ========================================================
# 6. MIGRATIONS & UPDATES
# ========================================================
#
# 6.1 Running Prisma Migrations
#
#   # Option A: Reset database (development only)
#   kubectl exec deployment/backend -- npx prisma migrate reset --accept-data-loss
#
#   # Option B: Apply new migrations
#   kubectl exec deployment/backend -- npx prisma migrate deploy
#
#   # Option C: Using migrate tool (recommended for prod)
#   # Edit prisma/schema.prisma, then:
#   kubectl exec deployment/backend -- npx prisma migrate save --experimental
#   kubectl exec deployment/backend -- npx prisma migrate up
#
# 6.2 Updating Secrets
#
#   # Rotate encryption key or JWT secrets:
#   # 1. Generate new values
#   # 2. Update Kubernetes secret:
#   kubectl create secret generic medichain-secrets \
#     --from-literal=encryption-key="$NEW_ENCRYPTION_KEY" \
#     --from-literal=jwt-access-secret="$NEW_JWT_ACCESS" \
#     --from-literal=jwt-refresh-secret="$NEW_JWT_REFRESH" \
#     --dry-run=client -o yaml | kubectl apply -f -
#
#   # 2. Note: Existing encrypted data will be inaccessible after key rotation
#   #   For production, use a key management service instead
#
#   # 3. Restart backend to pick up new secrets:
#   kubectl rollout restart deployment/backend
#
# 6.3 Feature Flag Updates
#
#   # Toggle via Kubernetes (updates ConfigMap):
#   kubectl edit configmap backend-config
#   # Or via admin portal (if wired)
#
#   # Or update .env and redeploy:
#   kubectl set env deployment/backend REDIS_URL=new_value
#
# ========================================================
# 7. MONITORING & LOGGING
# ========================================================
#
# 7.1 Health Checks
#
#   The manifests include liveness/readiness probes for all services.
#   Access:
#     kubectl get pods -n medichain
#     kubectl logs deployment/backend -n medichain
#     kubectl logs deployment/website -n medichain
#
# 7.2 Log Aggregation (Minimal)
#
#   No centralized log system configured by default.
#   View logs per-service:
#     kubectl logs -f deployment/backend -n medichain
#     kubectl logs -f deployment/website -n medichain
#     kubectl logs -f deployment/admin-portal -n medichain
#
#   For production, consider:
#   - Loki + Promtail (lightweight)
#   - Elastic Stack (heavier, beyond free tier)
#   - Dockerfile STDOUT logging (already configured)
#
# 7.3 Metrics (Optional)
#
#   If you have Prometheus + Grafana available:
#   - The backend exposes /metrics endpoint (Prometheus format)
#   - Frontend services don't currently emit metrics
#   - Resource usage can be viewed via: kubectl top pods -n medichain
#
# ========================================================
# QUICK REFERENCE COMMANDS
# ========================================================
#
# # Initialize everything (one-time):
#   kubectl create namespace medichain
#   kubectl create secret generic medichain-secrets \
#     --from-literal=encryption-key=$(openssl base64 -w0 32) \
#     --from-literal=jwt-access-secret=$(openssl rand -hex 32) \
#     --from-literal=jwt-refresh-secret=$(openssl rand -hex 32)
#
# # Deploy full stack:
#   kubectl apply -f k8s/medichain-production.yaml
#
# # Check status:
#   kubectl get all -n medichain
#   kubectl get pods -n medichain
#
# # View logs:
#   kubectl logs -f deployment/backend -n medichain
#   kubectl logs -f deployment/website -n medichain
#
# # Scale (if needing more replicas):
#   kubectl scale deployment/backend --replicas=2 -n medichain
#
# # Update a single env var:
#   kubectl set env deployment/backend REDIS_URL=redis://my-redis:6379 -n medichain
#
# # Rollout restart (picks up new env/config):
#   kubectl rollout restart deployment/backend -n medichain
#
# # Backup database (pg_dump):
#   kubectl exec deployment/db -n medichain -- pg_dump -U medichain medichain > backup.sql
#
# # Remove entire stack:
#   kubectl delete -f k8s/medichain-production.yaml
#   kubectl delete namespace medichain
#
# ========================================================
# 8. LIVE FREE-TIER TEST (Render + Vercel + Neon)
# ========================================================
#
# Use this path when you need PUBLIC URLs for testing without paying for a VM.
# All three services have a usable free tier:
#
#   Neon   - PostgreSQL (free, direct connection string)
#   Render - NestJS backend Web Service (free, sleeps when idle)
#   Vercel - website + admin-portal Next.js apps (free)
#
# Redis, OpenSearch, real SMTP, real SMS and AI are intentionally disabled.
# The backend degrades gracefully without them (PostgreSQL FTS for search,
# log-only email, console SMS, cached/DB fallbacks for rate limiting).
#
# NOTE: The root `docker-compose.yml` references `website/Dockerfile` and
# `admin-portal/Dockerfile`, which are not present in the repo. Use the
# managed PaaS path below for a live test instead of `docker compose up --build`.
#
# 8.1 Generate secrets (once, keep in a password manager)
#
#   PowerShell:
#     node -e "console.log('ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('base64'))"
#     node -e "console.log('JWT_ACCESS_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
#     node -e "console.log('JWT_REFRESH_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
#
#   Git Bash / Linux / macOS:
#     echo "ENCRYPTION_KEY=$(openssl rand -base64 32)"
#     echo "JWT_ACCESS_SECRET=$(openssl rand -hex 32)"
#     echo "JWT_REFRESH_SECRET=$(openssl rand -hex 32)"
#
#   ENCRYPTION_KEY must decode to exactly 32 bytes of base64. Changing it later
#   makes existing encrypted `platform_setting` values unreadable.
#
# 8.2 Neon database (direct connection)
#
#   1. Create a free project at https://neon.tech
#   2. Copy the **Direct connection** string (NOT the pooled/-pooler string,
#      because `prisma migrate` cannot run through PgBouncer).
#   3. Keep `?sslmode=require`; drop `channel_binding=require` for Prisma.
#      Example shape:
#        postgresql://<user>:<password>@ep-xxxx.us-east-2.aws.neon.tech/<db>?sslmode=require
#   4. In Render's Value box paste ONLY the URL - no `DATABASE_URL=` prefix,
#      no quotes, no leading space, no duplicate `DATABASE_URL` rows.
#
# 8.3 Render backend Web Service
#
#   New + -> Web Service -> connect GitHub repo:
#     Name:            medichain-backend   (URL: https://medichain-backend.onrender.com)
#     Root Directory:  (blank - must be blank so root package.json scripts resolve)
#     Runtime:         Node
#     Build Command:
#       npm ci --ignore-scripts --include=dev && npm run build --workspace=@medichain/shared-types --workspace=@medichain/shared-utils && npm run db:generate --workspace=@medichain/backend && npm run build --workspace=@medichain/backend
#     Start Command:
#       npm run start --workspace=@medichain/backend
#
#   Why those commands:
#     - Root Directory blank: `build:shared` and workspace scripts live in the
#       repo root. Setting `backend/` causes `Missing script: "build:shared"`.
#     - `--ignore-scripts`: `packages/ui` has `"prepare": "npm run build"`,
#       which would build every workspace during `npm ci` and fail.
#     - `--include=dev`: `@nestjs/cli` (nest build) and `prisma` are
#       devDependencies. With `NODE_ENV=production`, npm omits them and
#       `nest build` exits 127 (`nest: not found`).
#     - Only `shared-types` and `shared-utils` are built (the backend does not
#       need `@medichain/ui` or `@medichain/api-client`).
#
#   Environment variables (Render -> Environment):
#     NODE_ENV=test                 # see note below
#     PORT=                         # DELETE this row; Render injects its own PORT
#     APP_ROLE=api
#     API_PREFIX=api/v1
#     APP_NAME=MediChain
#     PUBLIC_BASE_URL=https://medichain-backend.onrender.com
#
#     DATABASE_URL=<Neon DIRECT connection string ending ?sslmode=require>
#     DATABASE_POOL_MIN=2
#     DATABASE_POOL_MAX=10
#     DATABASE_STATEMENT_TIMEOUT_MS=10000
#     DATABASE_SYNCHRONIZE=false
#
#     ENCRYPTION_KEY=<generated 32-byte base64>
#     JWT_ACCESS_SECRET=<generated hex>
#     JWT_REFRESH_SECRET=<generated hex>
#
#     REDIS_URL=                    # empty: degrades gracefully (lazyConnect)
#     SEARCH_USE_OPENSEARCH=false   # PostgreSQL FTS + pg_trgm fallback
#     SMTP_HOST=                    # empty: log-only email
#     SMTP_PORT=1025
#     SMTP_FROM="MediChain <no-reply@medichain.local>"
#     SMS_PROVIDER=console          # OTPs written to stdout only
#     AI_ENABLED=false
#     PAYMENT_DEFAULT_PROVIDER=mock
#     LOG_LEVEL=info
#     OTEL_ENABLED=false
#     RATE_LIMIT_ENABLED=false
#
#     CORS_ORIGINS=http://localhost:3000,http://localhost:3002
#       # update after Vercel deploys:
#       # CORS_ORIGINS=https://<website>.vercel.app,https://<admin>.vercel.app
#
#   Why NODE_ENV=test for a free live test:
#     backend/src/config/env.schema.ts refuses to boot in `production` with
#     `SMS_PROVIDER=console` (OTP codes in stdout) and with empty CORS_ORIGINS.
#     A free test without an SMS provider therefore uses `NODE_ENV=test`.
#     For real production, set `NODE_ENV=production`, a real SMS provider +
#     SMS_API_KEY, explicit CORS_ORIGINS, a real SMTP host, and Redis.
#
#   After saving env changes, click Save Changes and wait for the env redeploy,
#   or Manual Deploy -> Deploy latest commit.
#
# 8.4 Migrate + seed (run locally against Neon)
#
#   The Render runtime image contains only dist/ and node_modules/ (no Prisma
#   schema or seed scripts), so run these from the repo root on your machine:
#
#     $env:DATABASE_URL="<the same Neon DIRECT connection string>"  # PowerShell
#     npm run db:migrate
#     npm run db:seed          # follow prompts; save the admin credentials
#
# 8.5 Vercel frontends
#
#   Import the same GitHub repo twice:
#     1. website:       Root Directory = website,       NEXT_PUBLIC_API_URL=https://medichain-backend.onrender.com
#     2. admin-portal:  Root Directory = admin-portal,  NEXT_PUBLIC_API_URL=https://medichain-backend.onrender.com
#
#   NEXT_PUBLIC_* values are baked at build time; redeploy the frontends if the
#   backend URL changes.
#
# 8.6 Update CORS and smoke test
#
#   Back on Render -> Environment, set:
#     CORS_ORIGINS=https://<your-website>.vercel.app,https://<your-admin>.vercel.app
#   Save Changes and let Render redeploy.
#
#   Then open:
#     Website:      https://<your-website>.vercel.app
#     Admin Portal: https://<your-admin>.vercel.app
#     Backend:      https://medichain-backend.onrender.com/api/v1
#   Render free services sleep when idle: the first request can take 30-60s.
#
# 8.7 Troubleshooting (errors seen on this exact stack)
#
#   Missing script: "build:shared"
#     -> Root Directory must be blank, not `backend/`.
#
#   TS5107: Option 'moduleResolution=node10' is deprecated (packages/ui,
#   packages/shared-types, packages/shared-utils)
#   AND TS5103: Invalid value for '--ignoreDeprecations' (TS 5.7 rejects "6.0")
#     -> Root package.json pinned `typescript` to 5.7.2 and
#        `ignoreDeprecations` removed from packages/config/tsconfig/base.json.
#        TS 6 and TS 5.7 cannot share one ignoreDeprecations value.
#
#   @medichain/ui prepare script fails during `npm ci`
#     -> `npm ci --ignore-scripts --include=dev`.
#
#   `nest build` exits 127 (`nest: not found`)
#     -> `--include=dev` (or NODE_ENV=test so devDependencies are installed).
#
#   Invalid environment configuration: SMS_PROVIDER console not allowed in
#   production; CORS_ORIGINS must be configured
#     -> Set NODE_ENV=test for free testing and set CORS_ORIGINS explicitly.
#        Watch for duplicate NODE_ENV / CORS_ORIGINS rows in the Render UI.
#
#   P1012: Error validating datasource `db`: the URL must start with
#   `postgresql://` or `postgres://`
#     -> DATABASE_URL Value contains `DATABASE_URL=` prefix, quotes, a `psql`
#        command, or a leading space. Paste ONLY the URL. Use the Direct Neon
#        connection string and drop `channel_binding=require`.
#
#   "No open ports detected, continuing to scan..." + instance restarted
#     -> The app crashed before binding a port. Scroll UP in Render Logs for the
#        `[Nest] ERROR [ExceptionHandler]` / `Fatal error during application
#        bootstrap` lines; that is the real cause. Also remove any manual PORT
#        override so Render's injected PORT is used.
#
# ========================================================
# NEED HELP?
# - For Minikube/kind setup: see respective docs
# - For specific cloud free tiers: GKE, EKS, or AKS docs
# - For PostgreSQL backup/restore: kubectl exec + pg_dump
# - For TLS/HTTPS: Add Ingress + cert-manager later
#
# ========================================================
# License: MIT (same as the project)
# Generated: 2026-12-06 for self-hosted deployment