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
# NEED HELP?
# - For Minikube/kind setup: see respective docs
# - For specific cloud free tiers: GKE, EKS, or AKS docs
# - For PostgreSQL backup/restore: kubectl exec + pg_dump
# - For TLS/HTTPS: Add Ingress + cert-manager later
#
# ========================================================
# License: MIT (same as the project)
# Generated: 2026-12-06 for self-hosted deployment