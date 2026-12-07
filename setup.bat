@echo off
cd /d E:\D\MyCode\2026\Projects\GA_Edif_pharma

echo ==========================================
echo MediChain Local Development Setup
echo ==========================================

echo.
echo 1. Installing npm workspaces...
npm install

echo.
echo 2. Starting Docker infrastructure...
docker compose -f infra/docker/docker-compose.yml up -d

echo.
echo 3. Waiting for PostgreSQL to be healthy...
for /L %i in (1 1 30) do (
    timeout /t 1 /nobreak >nul
    docker compose -f infra/docker/docker-compose.yml exec postgres pg_isready -U medichain -d medichain 2>nul
    if %errorlevel% equ 0 (
        echo PostgreSQL healthy!
        goto pg_healthy
    )
)
echo ERROR: PostgreSQL not healthy
goto :eof

:pg_healthy

echo.
echo 4. Clearing Windows DATABASE_URL env var (points to wrong port 55433)...
reg delete "HKCU\Environment" /v DATABASE_URL /f 2>nul || true
setx DATABASE_URL "" /M 2>nul || true
setx DATABASE_URL "" 2>nul || true

echo.
echo 5. Ensuring backend .env exists and points to Docker...
if not exist backend\.env copy backend\.env.example backend\.env
findstr /i "DATABASE_URL=postgresql://medichain@127.0.0.1:55433" backend\.env && (
    sed -i "s|postgresql://medichain@127.0.0.1:55433/medichain?schema=public|postgresql://medichain:medichain@localhost:5432/medichain?schema=public|" backend\.env
    echo Fixed DATABASE_URL
)

echo.
echo 6. Building shared packages...
npm run build:shared

echo.
echo 7. Running database migrations...
cd backend
& "C:\nodejs\npm.ps1" run db:migrate

echo.
echo 8. Seeding database...
& "C:\nodejs\npm.ps1" run db:seed

echo.
echo 9. Generating Prisma client...
cd ..
& "C:\nodejs\npm.ps1" exec npx prisma generate

echo.
echo 10. Starting all services...
cd E:\D\MyCode\2026\Projects\GA_Edif_pharma
& "C:\nodejs\npm.ps1" run dev

echo.
echo ==========================================
echo Setup complete!
echo ==========================================
