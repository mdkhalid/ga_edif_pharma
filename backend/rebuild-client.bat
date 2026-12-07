@echo off
cd E:\D\MyCode\2026\Projects\GA_Edif_pharma\backend
rm -rf node_modules\@prisma\client
call "C:\nodejs\npm.ps1" exec npx prisma generate
