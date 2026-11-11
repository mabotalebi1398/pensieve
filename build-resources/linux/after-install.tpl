#!/bin/bash
# Pensiv .deb post-install script.
# = electron-builder's default script (symlink in /usr/bin, chrome-sandbox permissions,
#   mime/desktop databases) + an icon refresh so the icon shows up immediately.
# NOTE: electron-builder expands ${executable} and ${sanitizedProductName} while packaging.
#       Do not use any other ${...} expression in this file.

if type update-alternatives 2>/dev/null >&1; then
    # Remove previous link if it doesn't use update-alternatives
    if [ -L '/usr/bin/${executable}' -a -e '/usr/bin/${executable}' -a "`readlink '/usr/bin/${executable}'`" != '/etc/alternatives/${executable}' ]; then
        rm -f '/usr/bin/${executable}'
    fi
    update-alternatives --install '/usr/bin/${executable}' '${executable}' '/opt/${sanitizedProductName}/${executable}' 100 || ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
else
    ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
fi

# Check if user namespaces are supported by the kernel and working with a quick test:
if ! { [[ -L /proc/self/ns/user ]] && unshare --user true; }; then
    # Use SUID chrome-sandbox only on systems without user namespaces:
    chmod 4755 '/opt/${sanitizedProductName}/chrome-sandbox' || true
else
    chmod 0755 '/opt/${sanitizedProductName}/chrome-sandbox' || true
fi

if hash update-mime-database 2>/dev/null; then
    update-mime-database /usr/share/mime || true
fi

if hash update-desktop-database 2>/dev/null; then
    update-desktop-database /usr/share/applications || true
fi

# ---- Pensiv: make sure the application icon is found on every desktop ----------
# 1) /usr/share/pixmaps is searched by all desktop environments even when the
#    icon-theme cache is stale or missing.
if [ -f '/usr/share/icons/hicolor/512x512/apps/${executable}.png' ]; then
    install -D -m 0644 '/usr/share/icons/hicolor/512x512/apps/${executable}.png' '/usr/share/pixmaps/${executable}.png' || true
fi
# 2) Refresh the icon-theme cache so GNOME / KDE / XFCE / Cinnamon pick it up now.
if hash gtk-update-icon-cache 2>/dev/null; then
    gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true
fi
exit 0
