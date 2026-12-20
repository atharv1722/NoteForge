@echo off
setlocal
cd /d "%~dp0"

title NoteForge Local - 100%% Offline Study Workspace
echo ============================================================
echo   NoteForge Local - Offline Engineering Study Workspace
echo   Storage Directory: %~dp0workspace_data
echo ============================================================

where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
  echo [ERROR] Node.js was not found in PATH. Please install Node.js 18+.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/3] Installing local dependencies...
  call npm.cmd install
  if %ERRORLEVEL% neq 0 (
    echo [ERROR] Dependency installation failed.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [2/3] Building production client and server bundles...
  call npm.cmd run build
  if %ERRORLEVEL% neq 0 (
    echo [ERROR] Production build failed.
    pause
    exit /b 1
  )
) else if not exist "dist-server\server\index.js" (
  echo [2/3] Compiling local server bundle...
  call npm.cmd run build:server
)

set PORT=3456
echo [3/3] Launching NoteForge Local on http://127.0.0.1:%PORT% ...
start "" cmd /c "timeout /t 2 /nobreak >nul & start "" http://127.0.0.1:%PORT%"
node "dist-server\server\index.js"
pause
