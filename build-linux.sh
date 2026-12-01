#!/bin/bash
# Builds the Linux installers (.deb + AppImage) into dist-installer/
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
exec "$DIR/build-linux-installer.sh" "$@"
