# MediChain Backend Dockerfile
# ---------------------------------------------------------
# Phase 0-5: Full backend for self-hosted Docker/Kubernetes
# ---------------------------------------------------------
# Multi-stage build for minimal production image
#
# Build:  npx nest build (produces dist/)
# Run:    docker build -t medichain/backend .
# Run:    docker run -p 3001:3001 medichain/backend
#
# ENV vars (from k8s ConfigMap or docker -e):
#   NODE_ENV, PORT, DATABASE_URL, ENCRYPTION_KEY, JWT_ACCESS_SECRET,
#   JWT_REFRESH_SECRET, REDIS_URL, SMTP_HOST, SMS_PROVIDER,
#   AI_ENABLED, AI_DEFAULT_PROVIDER, AI_DEFAULT_MODEL, AI_EMBEDDING_MODEL,
#   AI_API_KEY, AI_FEATURES__PRESCRIPTION_OCR, AI_FEATURES__SEMANTIC_SEARCH,
#   AI_FEATURES__DEMAND_FORECAST, AI_FEATURES__DESCRIPTION_ENRICH,
#   AI_FEATURES__*, FF_*, etc.

FROM node:20-alpine AS builder

# Set working directory
WORKDIR /app

# Install dependencies first (layer caching)
COPY package.json package-lock.json* ./
RUN npm ci

# Copy source code
COPY nest-cli.json .
COPY tsconfig.json .
COPY src ./src
COPY prisma ./prisma

# Build TypeScript and NestJS
RUN npm run build --configuration production

# ---------------------------------------------------------
# Production stage
# ---------------------------------------------------------
FROM node:20-alpine

WORKDIR /app

# Create non-root user
RUN addgroup -S nodegroup && adduser -S nodeuser -G nodegroup

# Copy built output from builder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules

# Set ownership
RUN chown -R nodeuser:nodegroup /app

# Switch to non-root user
USER nodeuser

# Expose port
EXPOSE 3001

# Start the application
# Entry point reads config from environment variables
CMD ["node", "main.js"]
