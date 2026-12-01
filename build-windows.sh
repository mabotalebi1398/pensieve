#!/bin/bash
# Builds the Windows installer (.exe) into dist-installer/ using electron-builder from Linux
set -e
cd "$(dirname "$0")"

echo "============================================"
echo "  Pensiv - Building Windows installer (from Linux)"
echo "============================================"

if [ "$(id -u)" = "0" ]; then
    echo "[ERROR] Do not run this script with sudo/root."
    echo "        Run it as your normal user:  ./build-windows.sh"
    exit 1
fi

if ! command -v node >/dev/null 2>&1; then
    echo "[ERROR] Node.js not found. Install Node.js 22 LTS, e.g.:"
    echo "        curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -"
    echo "        sudo apt-get install -y nodejs"
    exit 1
fi

if ! node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit((a>22||(a===22&&b>=12))?0:1)"; then
    echo "[ERROR] Node.js $(node -v) is too old. Node.js 22.12 or newer is required."
    exit 1
fi

echo "[1/2] Checking dependencies..."
if [ ! -d "node_modules" ]; then
    npm install
fi

echo "[2/2] Building the app and Windows installer..."
npm run dist:win

echo "============================================"
echo "  Done. Windows installer is in: dist-installer/"
ls -1 dist-installer/*.exe 2>/dev/null | sed 's/^/    /'
echo "============================================"
