@echo off
setx DATABASE_URL "" /M
setx DATABASE_URL "" 
echo DATABASE_URL cleared
set DATABASE_URL=
echo Current value: %DATABASE_URL%
