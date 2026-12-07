#!/ This script performs the complete local development setup for MediChain.
# It handles: Docker infrastructure, environment setup, database migration, and starting all services.
# Run this from the repo root: E:\D\MyCode\2026\Projects\GA_Edif_pharma

set -e

echo "=== MediChain Local Development Setup ==="

# 1. Kill any stale node processes
echo "--- Killing stale node processes ---"
taskkill /F /IM node.exe 2>nul || true
timeout /t 2 /nobreak

# 2. Ensure Docker is running and infrastructure is up
echo "--- Starting Docker infrastructure ---"
cd E:\D\MyCode\2026\Projects\GA_Edif_pharma
docker compose -f infra/docker/docker-compose.yml up -d

# Wait for PostgreSQL to be healthy
echo "--- Waiting for PostgreSQL to be healthy ---"
for /L %i in (1,1,30) do (
    timeout /t 1 /nobreak >nul
    docker compose -f infra/docker/docker-compose.yml exec postgres pg_isready -U medichain -d medichain 2>nul && echo "PostgreSQL healthy!" && goto :pg_healthy
)
echo "ERROR: PostgreSQL not healthy after 30 seconds"
exit 1
:pg_healthy

# 3. Clear the Windows DATABASE_URL environment variable that points to port 55433
echo "--- Clearing Windows DATABASE_URL env var ---"
reg delete "HKCU\Environment" /v DATABASE_URL /f 2>nul || true
setx DATABASE_URL "" /M 2>nul || true
setx DATABASE_URL "" 2>nul || true

# 4. Create the backend .env file if it doesn't exist
if not exist backend\.env (
    echo "--- Creating backend .env file ---"
    copy backend\.env.example backend\.env 2>nul || echo "Warning: could not copy .env.example"
)

# 5. Fix the .env to point to Docker (5432 instead of 55433)
echo "--- Fixing DATABASE_URL in .env ---"
findstr /i "DATABASE_URL=postgresql://medichain@127.0.0.1:55433" backend\.env && (
    sed -i "s|postgresql://medichain@127.0.0.1:55433/medichain?schema=public|postgresql://medichain:medichain@localhost:5432/medichain?schema=public|" backend\.env
    echo "Fixed DATABASE_URL to use Docker port 5432"
)

# 6. Build shared packages
echo "--- Building shared packages ---"
cd E:\D\MyCode\2026\Projects\GA_Edif_pharma\npm run build:shared

# 7. Run database migrations
echo "--- Running database migrations ---"
cd E:\D\MyCode\2026\Projects\GA_Edif_pharma\backend
& "C:\nodejs\npm.ps1" run db:migrate

# 8. Seed the database
echo "--- Seeding database ---"
& "C:\nodejs\npm.ps1" run db:seed

# 9. Generate Prisma client
echo "--- Generating Prisma client ---"
& "C:\nodejs\npm.ps1" exec npx prisma generate

# 10. Start all services via Turborepo
echo "--- Starting all services (npm run dev) ---"
cd E:\D\MyCode\2026\Projects\GA_Edif_pharma
& "C:\nodejs\npm.ps1" run dev

echo "=== Setup complete! ==="
echo ""
echo "Services available at:"
echo "  Website:      http://localhost:3000"
echo "  Admin portal: http://localhost:3002"
echo "  Backend API:  http://localhost:3001/api/v1"
echo "  Swagger UI:   http://localhost:3001/docs"
echo "  MailHog:      http://localhost:8025"
echo "  MinIO console: http://localhost:9001"
echo "  OpenSearch:   http://localhost:5601"
echo ""
echo "Default login credentials:"
echo "  Admin user: printed by 'npm run db:seed' (or set SEED_ADMIN_PASSWORD in .env)"
echo "  Medichain user: can register via the website"
