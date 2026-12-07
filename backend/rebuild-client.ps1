Remove-Item -Path "E:\D\MyCode\2026\Projects\GA_Edif_pharma\backend\node_modules\@prisma\client" -Recurse -Force
& "C:\nodejs\npm.ps1" exec npx prisma generate --schema=prisma/schema.prisma
