@echo off
setlocal
cd /d "%~dp0"
if not exist "frontend\node_modules\vite\bin\vite.js" (
  echo Run setup_windows.bat first.
  exit /b 1
)
node frontend\node_modules\vite\bin\vite.js --host 127.0.0.1
