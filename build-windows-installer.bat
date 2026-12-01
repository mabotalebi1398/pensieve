@echo off
setlocal
title Pensiv - Build Windows Installer
cd /d "%~dp0"

echo ============================================
echo   Pensiv - Building Windows installer
echo ============================================

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js not found. Install Node.js 22 LTS from https://nodejs.org and run this file again.
    pause
    exit /b 1
)

node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit((a>22||(a===22&&b>=12))?0:1)"
if errorlevel 1 (
    echo [ERROR] Your Node.js is too old. Node.js 22.12 or newer is required ^(https://nodejs.org^).
    pause
    exit /b 1
)

echo [1/2] Installing dependencies (first run takes a few minutes)...
call npm install
if errorlevel 1 (
    echo [ERROR] npm install failed. See the messages above.
    pause
    exit /b 1
)

echo [2/2] Building the app and the installer...
call npm run dist:win
if errorlevel 1 (
    echo [ERROR] Build failed. See the messages above.
    pause
    exit /b 1
)

echo ============================================
echo   Done. Installer: dist-installer\Pensiv Setup 1.0.0.exe
echo ============================================
pause
