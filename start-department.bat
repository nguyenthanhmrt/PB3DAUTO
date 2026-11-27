@echo off
setlocal
cd /d "%~dp0"
title Phong Ky Thuat Phan Mem 3D v4.0

echo ====================================================================
echo   Phong Ky Thuat Phan Mem 3D v4.0 - AI Engineering Department
echo ====================================================================
echo.

if not exist "node_modules" (
  echo [+] Dang cai dat phu thuoc npm...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install that bai.
    pause
    exit /b 1
  )
)

echo [+] Dang giai phong cong 5050 cu (neu co) va khoi dong CIT Voice Bridge tai http://localhost:5050 ...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 5050 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
start "CIT Voice Bridge (5050)" cmd /k "cd /d ""%~dp0"" && node scripts\cit-voice-bridge.js"

echo [+] Dang khoi dong Vite Dev Server tai http://localhost:5174 ...
start "PB3DAUTO Vite (5174)" cmd /k "cd /d ""%~dp0"" && npm run dev"

timeout /t 3 /nobreak >nul
start http://localhost:5174
echo [OK] Da mo trinh duyet tai http://localhost:5174
