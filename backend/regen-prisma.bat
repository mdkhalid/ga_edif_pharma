@echo off
cd E:\D\MyCode\2026\Projects\GA_Edif_pharma\backend
if exist node_modules\.prisma\rmdir /s /q node_modules\.prisma
echo Regenerating Prisma client...
rem Use the binary from node_modules if available, otherwise use global
rem Try prisma from npm exec first
npx --yes prisma generate 2>/dev/null || goto :fallback
goto :eof

:fallback
rem Try using npx from the path
rem Get the short path
for /f "tokens=*" %I in ('dir "node_modules\.prisma" /a:d /b 2>nul') do (
    set PRISMA_PATH="%I"
)
echo Using: %PRISMA_PATH%
%PRISMA_PATH%\node_modules\.bin\prisma generate 2>/dev/null
