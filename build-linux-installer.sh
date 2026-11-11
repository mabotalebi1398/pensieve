#!/bin/bash
# Builds the Linux installers (.deb + AppImage) into dist-installer/
set -e
cd "$(dirname "$0")"

echo "============================================"
echo "  Pensiv - Building Linux installers"
echo "============================================"

if [ "$(id -u)" = "0" ]; then
    echo "[ERROR] Do not run this script with sudo/root (it would create root-owned files)."
    echo "        Run it as your normal user:  ./build-linux-installer.sh"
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
    echo "        After updating:  rm -rf node_modules package-lock.json  and run this script again."
    exit 1
fi

echo "[1/2] Installing dependencies (first run takes a few minutes)..."
npm install

echo "[2/2] Building the app and the installers..."
npm run dist:linux

echo "============================================"
echo "  Done. Installers are in: dist-installer/"
ls -1 dist-installer/*.deb dist-installer/*.AppImage 2>/dev/null | sed 's/^/    /'
echo "  Install the .deb with:  sudo apt install ./dist-installer/pensiv_*_amd64.deb"
echo "============================================"
