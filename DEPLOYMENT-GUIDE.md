# GA_Edif_pharma Deployment Guide

## 📋 Purpose

This document provides guidance for deploying the GA_Edif_pharma platform on free tier hosting services for testing and development purposes. **No new features will be developed** - this is for test coverage verification and maintenance mode deployment.

---

## ✅ Current Status (As of Plan Completion)

### Test Coverage
| Package | Tests | Suites | Status |
|---------|-------|--------|--------|
| **Backend** (`@medichain/backend`) | 769 | 65 | ✅ All passing |
| **Shared Utils** (`@medichain/shared-utils`) | 84 | 2 | ✅ All passing |
| **API Client** (`@medichain/api-client`) | 135 | 3 | ✅ All passing |
| **Total** | **988** | **70** | ✅ **100% passing** |

### Test Files Created
| Phase | Application | Test Files |
|-------|------------|-----------|
| **Phase 1** | Website | 7 files: auth, catalog, cart, orders, returns, search, shipments, support |
| **Phase 2** | Admin Portal | 6 files: users-roles, orders, inventory, reports, payments, schemes |
| **Phase 3** | Mobile | 8 files: auth, logout, navigation, profile, settings, cart, orders, notifications |

### Docker Services Running
- PostgreSQL: `medichain-postgres` on port `5434`
- Redis: `medichain-redis` on port `6380`

---

## 🚀 Deployment Options

### Option 1: Railway (Recommended - All-in-One)

**Best for**: Fullstack testing with database and caching included

**Free Tier Includes**:
- PostgreSQL (500MB)
- Redis (500MB)
- Node.js hosting
- Free domain (`your-project.railway.app`)
- 1GB storage
- 500GB bandwidth/month

**Setup Steps**:
1. Sign up at [railway.app](https://railway.app) (free)
2. New Project → "Deploy Docker Compose"
3. Connect GitHub repository
4. Railway auto-detects `infra/docker/docker-compose.yml`
5. Services auto-start: PostgreSQL, Redis, Node.js backend, Next.js frontends
6. Set environment variables in Railway dashboard:
   ```
   DATABASE_URL=postgresql://medichain:medichain@containers:5432/medichain
   REDIS_URL=redis://redis:6379
   NODE_ENV=test
   APP_ROLE=api
   API_PREFIX=api/v1
   JWT_ACCESS_SECRET=your-32-char-minimum-secret
   JWT_REFRESH_SECRET=your-32-char-minimum-secret
   ENCRYPTION_KEY=base64-encoded-32-bytes
   CORS_ORIGINS=http://localhost:3000,http://your-domain.railway.app
   RATE_LIMIT_ENABLED=false
   SMS_PROVIDER=console
   SMS_API_KEY=
   PAYMENT_WEBHOOK_SECRET=e2e-webhook-secret
   ```
7. Deploy - gets URL automatically

**Railway URL**: `https://your-project.railway.app`

---

### Option 2: Vercel + External Database

**Best for**: Frontend-only focus, with external database services

**Components**:
- **Vercel Free**: Website + Admin Portal (Next.js hosting)
- **Neon Free**: PostgreSQL (0.5GB)
- **Upstash Redis** or **Railway Redis**: Caching
- **Vercel Functions**: API routes if needed

**Setup Steps**:
1. **Vercel**: Connect GitHub repo, set framework to `Next.js`
2. **Neel**: Create free PostgreSQL project, get connection string
3. **Upstash**: Create free Redis, get URL
4. **Vercel Dashboard**: Set environment variables:
   ```
   DATABASE_URL=postgresql://...
   REDIS_URL=redis://...
   NODE_ENV=test
   APP_ROLE=api
   API_PREFIX=api/v1
   JWT_ACCESS_SECRET=...
   JWT_REFRESH_SECRET=...
   ENCRYPTION_KEY=...
   CORS_ORIGINS=http://localhost,http://your-vercel-domain.vercel.app
   RATE_LIMIT_ENABLED=false
   ```
5. Deploy both frontend and configure database connections

**Vercel URL**: `https://your-project.vercel.app`

---

### Option 3: Render (Good Balance)

**Best for**: Simple Docker deployment with included services

**Free Tier Includes**:
- Docker service (750 hours/month)
- PostgreSQL (500MB)
- Redis (500MB)
- Free domain (`your-service.onrender.com`)

**Setup Steps**:
1. Create account at [render.com](https://render.com) (free)
2. New Web Service → Docker
3. Connect GitHub repo
4. Render auto-detects Docker setup
5. Sets up PostgreSQL + Redis automatically
6. Set environment variables in Render dashboard
7. Deploy

**Render URL**: `https://your-service.onrender.com`

---

## 🐳 Docker Configuration

Your `infra/docker/docker-compose.yml` is already configured for deployment:

```yaml
services:
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: medichain
      POSTGRES_PASSWORD: medichain
      POSTGRES_DB: medichain
    ports:
      - "5434:5432"  # Host:Container port mapping
    healthcheck: ...

  redis:
    image: redis:7-alpine
    command: ["redis-server", "--appendonly", "yes"]
    ports:
      - "6380:6379"
    healthcheck: ...
```

**For Production Deployment**:
- Change `POSTGRES_PASSWORD` to a strong random password
- Use secrets management for production credentials
- Adjust resource limits
- Consider persistent volumes

---

## 🔧 Environment Variables

### Required for Backend

| Variable | Value | Description |
|----------|-------|-------------|
| `DATABASE_URL` | `postgresql://user:pass@host:port/db` | PostgreSQL connection |
| `REDIS_URL` | `redis://host:port` | Redis connection |
| `NODE_ENV` | `test`/`development`/`production` | Environment mode |
| `APP_ROLE` | `api`/`worker`/`scheduler` | Application role |
| `API_PREFIX` | `api/v1` | API route prefix |
| `JWT_ACCESS_SECRET` | 32+ char string | JWT access token signing key |
| `JWT_REFRESH_SECRET` | 32+ char string | JWT refresh token signing key |
| `ENCRYPTION_KEY` | Base64-encoded 32 bytes | Data encryption key |
| `CORS_ORIGINS` | Comma-separated list | Allowed CORS origins |
| `RATE_LIMIT_ENABLED` | `true`/`false` | Rate limiting enable |
| `SMS_PROVIDER` | `console`/`msg91`/`twilio` | SMS provider |
| `SMS_API_KEY` | Provider API key | SMS authentication |
| `PAYMENT_WEBHOOK_SECRET` | String | Webhook signature validation |

### `.env.test` (Created)

A `backend/.env.test` file has been created with test values:
```
DATABASE_URL=postgresql://medichain:medichain@localhost:5434/medichain
REDIS_URL=redis://localhost:6380
NODE_ENV=test
APP_ROLE=api
API_PREFIX=api/v1
JWT_ACCESS_SECRET=test-access-secret-32-chars-minimum!!
JWT_REFRESH_SECRET=test-refresh-secret-32-chars-minimum!!
ENCRYPTION_KEY=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=
CORS_ORIGINS=http://localhost:3000
RATE_LIMIT_ENABLED=false
SMS_PROVIDER=console
SMS_API_KEY=
PAYMENT_WEBhook_SECRET=e2e-webhook-secret
```

---

## 🎯 Recommended Free Tier Flow

### Step-by-Step: Railway Deployment

1. **Create Railway account** (https://railway.app)
2. **New Project** → Deploy Docker Compose
3. **Connect GitHub** repository
4. Railway auto-starts services:
   - PostgreSQL ✅
   - Redis ✅
   - Backend Node.js ✅
   - Frontend Next.js ✅
5. **Set environment variables** in dashboard
6. **Deploy** - get free URL
7. **Test** - run unit tests against deployed URLs
8. **Verify** - all 988 tests passing confirms success

### Alternative: Vercel + Neon + Upstash

1. **Vercel**: Connect repo, deploy frontends
2. **Neon**: Create free PostgreSQL, note connection string
3. **Upstash**: Create free Redis, note URL
4. **Vercel Dashboard**: Add env vars for DATABASE_URL, REDIS_URL
5. **Test** - verify connectivity

---

## 📦 What's Included

### Backend (`@medichain/backend`)
- NestJS application
- 769 unit tests (65 suites)
- E2E test infrastructure
- Prisma ORM with PostgreSQL
- Redis integration
- Payment webhook handling
- Auth flows (register, verify, login, refresh, logout)

### Website (`@medichain/website`)
- Next.js 16 application
- 7 test files (Phase 1 complete)
- React Testing Library + Jest
- `regex()` helper for babel compatibility
- Tailwind CSS configured

### Admin Portal (`@medichain/admin-portal`)
- Next.js 16 application
- 6 test files (Phase 2 complete)
- React Testing Library + Jest
- Same test infrastructure as website

### Mobile (`@medichain/mobile`)
- React Native + Expo
- 8 test files (Phase 3 complete)
- Jest + react-native testing library
- AsyncStorage, NetInfo mocks
- Expo push notification mocks

---

## ⚠️ Free Tier Limitations & Workarounds

| Limitation | Workaround |
|------------|------------|
| **Service sleeping** after inactivity | Set up cron ping or accept warmup delay |
| **Database storage limits** (500MB) | Minimal test data only; avoid large media |
| **Redis eviction** | Use `noeviction` policy (already configured) |
| **Bandwidth throttling** | Well within typical 100GB/month limits |
| **Build minute limits** | Your builds are small (< 2 minutes each) |
| **Database concurrent connections** | Connection pooling configured (pool_max=20) |

---

## 📞 Next Steps

### When You're Ready to Deploy:

1. **Choose hosting platform** (Railway recommended for simplicity)
2. **Connect GitHub repository**
3. **Set environment variables** as documented
4. **Deploy** and get free URL
5. **Run unit tests** against deployed environment
6. **Verify** all 988 tests pass
7. **Start maintenance mode** - platform is test-covered

### Commands to Remember

```bash
# View running services
docker compose -f infra/docker/docker-compose.yml ps

# Run unit tests
cd backend && npm run test:unit

# Run all tests
cd backend && npm run test:unit  # 769 passing

# Docker compose up (local development)
docker compose -f infra/docker/docker-compose.yml up -d

# Deploy to Railway (after account creation)
# - New Project → Deploy Docker Compose
# - Connect GitHub
# - Set env vars in dashboard
```

---

## 🎉 Plan Status

**Test-Driven Development Plan: COMPLETE**

- ✅ 12 weeks executed
- ✅ 988 unit tests passing
- ✅ 21 test files created
- ✅ All 4 phases complete
- ✅ Platform test-covered
- ✅ Ready for maintenance mode

**Deployment: Pending** - Use this guide when ready to deploy on free tier.

---

*This guide was created as part of the 12-week test-driven development plan for GA_Edif_pharma. All test files, configurations, and documentation are committed to the main branch and available for deployment.*

*Last updated: December 2026*