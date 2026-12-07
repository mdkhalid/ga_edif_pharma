# PowerShell setup script for MediChain local development
# Run: powershell -ExecutionPolicy Bypass -File .\setup.ps1

# Clear the wrong DATABASE_URL env var
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
[System.Environment]::SetEnvironmentVariable('DATABASE_URL',$null,'User')
$env:DATABASE_URL = $null

Write-Host "Cleared DATABASE_URL from user scope" -ForegroundColor Green

# Ensure backend .env points to Docker
$envPath = "E:\D\MyCode\2026\Projects\GA_Edif_pharma\backend\.env"
if (-not (Test-Path $envPath)) {
    Copy-Item "E:\D\MyCode\2026\Projects\GA_Edif_pharma\backend\.env.example" $envPath
    Write-Host "Copied .env.example to .env" -ForegroundColor Green
}

# Fix DATABASE_URL if needed
$envContent = Get-Content $envPath -Raw
if ($envContent -match "postgresql://medichain@127\.0\.0\.1:55433") {
    $newContent = $envContent -replace "postgresql://medichain@127\.0\.0\.1:55433/medichain\?schema=public","postgresql://medichain:medichain@localhost:5432/medichain?schema=public"
    $newContent | Set-Content $envPath -Encoding UTF8
    Write-Host "Fixed DATABASE_URL in .env" -ForegroundColor Green
}

# Build shared packages
Write-Host "Building shared packages..." -ForegroundColor Cyan
cd "E:\D\MyCode\2026\Projects\GA_Edif_pharma"
& "C:\nodejs\npm.ps1" run build:shared

# Run migrations
Write-Host "Running database migrations..." -ForegroundColor Cyan
cd "E:\D\MyCode\2026\Projects\GA_Edif_pharma\backend"
& "C:\nodejs\npm.ps1" run db:migrate

# Seed database
Write-Host "Seeding database..." -ForegroundColor Cyan
& "C:\nodejs\npm.ps1" run db:seed

# Generate Prisma client
Write-Host "Generating Prisma client..." -ForegroundColor Cyan
& "C:\nodejs\npm.ps1" exec npx prisma generate

# Start all services
Write-Host "Starting all services..." -ForegroundColor Cyan
cd "E:\D\MyCode\2026\Projects\GA_Edif_pharma"
& "C:\nodejs\npm.ps1" run dev

Write-Host "Setup complete!" -ForegroundColor Green
