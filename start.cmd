@echo off
cd /d "%~dp0"
if not exist package.json (
  echo Project files are missing. Extract the whole ZIP archive first.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 or newer, then run this file again.
  pause
  exit /b 1
)
if not exist node_modules\express\package.json (
  call npm install --omit=dev
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node server.js
pause
