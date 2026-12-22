/**
 * Electron main process for Pensiv.
 *
 *  1. Generates a random per-launch token and starts the bundled Express server
 *     (dist/server.cjs) in-process on http://127.0.0.1:3000 (loopback only).
 *     Every /api/* request must carry the token, so other programs or web pages
 *     on this machine cannot use the API.
 *  2. Before opening the window it verifies (HMAC proof) that the program
 *     answering on port 3000 really is OUR server — never a look-alike that
 *     grabbed the port first — otherwise it shows an error and quits.
 *  3. Opens a sandboxed, context-isolated window. The preload script exposes
 *     only the token and get/set/clear for the Gemini API key.
 *  4. Stores the Gemini key with Electron safeStorage (Windows Credential
 *     Manager / macOS Keychain / Linux Secret Service), never in localStorage
 *     or in app backups.
 *  5. Locks down navigation, popups, <webview>, permissions and IPC senders.
 */

const { app, BrowserWindow, ipcMain, safeStorage, shell, session, dialog, Tray, Menu, nativeImage, clipboard, screen } = require("electron");
const path = require("path");
const fs = require("fs");
const http = require("http");
const net = require("net");
const crypto = require("crypto");

process.env.NODE_ENV = "production";
if (process.platform === "linux") {
  app.commandLine.appendSwitch("enable-transparent-visuals");
}

let PORT = 3000;
let APP_ORIGIN = `http://127.0.0.1:${PORT}`;
const LOCAL_TOKEN = crypto.randomBytes(32).toString("hex");
const EXPECTED_PROOF = crypto.createHmac("sha256", LOCAL_TOKEN).update("pensiv-ping").digest("hex");
const KEY_FILE = path.join(app.getPath("userData"), "secure-gemini-key.bin");
const DIRS_FILE = path.join(app.getPath("userData"), "approved-backup-dirs.json");
const STATE_FILE = path.join(app.getPath("userData"), "pensiv-app-state.json");
const START_AS_WIDGET = process.argv.includes("--widget");
const LINUX_AUTOSTART_FILE = path.join(app.getPath("home"), ".config", "autostart", "pensiv-widget.desktop");

let mainWindow = null;
let widgetWindow = null;
let tray = null;
let dockExpanded = false;
const DOCK_COLLAPSED_W = 72;
const DOCK_COLLAPSED_H = 164;
const DOCK_EXPANDED_W = 420;
const DOCK_EXPANDED_H = 580;
const DOCK_CONFIG_FILE = path.join(app.getPath("userData"), "dock-config.json");

function loadDockConfig() {
  try {
    if (fs.existsSync(DOCK_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DOCK_CONFIG_FILE, "utf8"));
      return {
        side: parsed.side === "left" ? "left" : "right",
        y: typeof parsed.y === "number" && Number.isFinite(parsed.y) ? parsed.y : null,
      };
    }
  } catch {}
  return { side: "right", y: null };
}

function saveDockConfig(cfg) {
  try {
    fs.writeFileSync(DOCK_CONFIG_FILE, JSON.stringify({ side: cfg.side, y: cfg.y }, null, 2), "utf8");
  } catch {}
}

function computeDockBounds(expanded, side, anchorY) {
  const { workArea } = screen.getPrimaryDisplay();
  const width = expanded ? DOCK_EXPANDED_W : DOCK_COLLAPSED_W;
  const height = expanded ? Math.min(DOCK_EXPANDED_H, Math.max(420, workArea.height - 32)) : DOCK_COLLAPSED_H;
  const x = side === "left" ? workArea.x : workArea.x + workArea.width - width;
  const defaultY = Math.round(workArea.y + (workArea.height - DOCK_COLLAPSED_H) * 0.45);
  const rawY = typeof anchorY === "number" && Number.isFinite(anchorY) ? anchorY : defaultY;
  const minY = workArea.y + 8;
  const maxY = Math.max(minY, workArea.y + workArea.height - height - 8);
  const y = Math.min(maxY, Math.max(minY, Math.round(rawY)));
  return { x, y, width, height };
}
let isQuitting = false;

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
function isAppUrl(url) {
  try {
    return new URL(url).origin === APP_ORIGIN;
  } catch {
    return false;
  }
}

function openExternalSafe(url) {
  try {
    const u = new URL(url);
    // Only plain web links; never file:, smb:, custom protocol handlers, etc.
    if (u.protocol === "https:" || u.protocol === "http:") shell.openExternal(u.toString());
  } catch {
    /* ignore malformed URLs */
  }
}

function assertTrustedSender(event) {
  const url = event.senderFrame && event.senderFrame.url;
  if (!url || !isAppUrl(url)) throw new Error("Untrusted IPC sender");
}

// ---------------------------------------------------------------------------
// Gemini API key storage
// File format: 1 marker byte ('E' = safeStorage-encrypted, 'P' = plain text
// fallback when the OS offers no credential store) followed by the payload.
// Files written by older builds have no marker and are read as legacy data.
// ---------------------------------------------------------------------------
const MARK_ENC = 0x45;
const MARK_PLAIN = 0x50;

function readStoredApiKey() {
  try {
    if (!fs.existsSync(KEY_FILE)) return "";
    const buf = fs.readFileSync(KEY_FILE);
    if (buf.length === 0) return "";
    if (buf[0] === MARK_ENC) return safeStorage.decryptString(buf.subarray(1));
    if (buf[0] === MARK_PLAIN) return buf.subarray(1).toString("utf8");
    // legacy (no marker)
    try {
      if (safeStorage.isEncryptionAvailable()) return safeStorage.decryptString(buf);
    } catch {
      /* fall through */
    }
    return buf.toString("utf8");
  } catch {
    return "";
  }
}

function writeStoredApiKey(key) {
  if (!key) {
    try {
      fs.unlinkSync(KEY_FILE);
    } catch {
      /* nothing to delete */
    }
    return;
  }
  fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
  const encrypted = safeStorage.isEncryptionAvailable();
  const payload = encrypted ? safeStorage.encryptString(key) : Buffer.from(key, "utf8");
  fs.writeFileSync(KEY_FILE, Buffer.concat([Buffer.from([encrypted ? MARK_ENC : MARK_PLAIN]), payload]), { mode: 0o600 });
}

ipcMain.handle("pensiv:get-api-key", (event) => {
  assertTrustedSender(event);
  return readStoredApiKey();
});
ipcMain.handle("pensiv:set-api-key", (event, key) => {
  assertTrustedSender(event);
  if (typeof key !== "string" || key.length > 512) throw new Error("Invalid key");
  writeStoredApiKey(key.trim());
  return true;
});
ipcMain.handle("pensiv:clear-api-key", (event) => {
  assertTrustedSender(event);
  writeStoredApiKey("");
  return true;
});

// ---------------------------------------------------------------------------
// Unified persistent state across dynamic ports
// Ensures user data is never lost or partitioned when port changes
// ---------------------------------------------------------------------------
ipcMain.handle("pensiv:get-persistent-state", (event) => {
  assertTrustedSender(event);
  try {
    if (fs.existsSync(STATE_FILE)) {
      return fs.readFileSync(STATE_FILE, "utf8");
    }
  } catch (e) {
    console.error("Error reading persistent state:", e);
  }
  return null;
});

function broadcastStateUpdated(excludeWebContentsId = null) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && win.webContents.id !== excludeWebContentsId) {
      win.webContents.send("pensiv:state-updated");
    }
  }
}

ipcMain.handle("pensiv:set-persistent-state", (event, jsonString) => {
  assertTrustedSender(event);
  try {
    if (typeof jsonString === "string") {
      fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
      fs.writeFileSync(STATE_FILE, jsonString, { mode: 0o600 });
      broadcastStateUpdated(event.sender.id);
      return true;
    }
  } catch (e) {
    console.error("Error writing persistent state:", e);
  }
  return false;
});

ipcMain.handle("pensiv:open-task-widget", (event) => {
  assertTrustedSender(event);
  createOrFocusWidgetWindow();
  return true;
});

ipcMain.handle("pensiv:close-task-widget", (event) => {
  assertTrustedSender(event);
  if (widgetWindow && !widgetWindow.isDestroyed()) widgetWindow.close();
  return true;
});

ipcMain.handle("pensiv:toggle-widget-pin", (event) => {
  assertTrustedSender(event);
  if (!widgetWindow || widgetWindow.isDestroyed()) return false;
  const next = !widgetWindow.isAlwaysOnTop();
  widgetWindow.setAlwaysOnTop(next);
  return next;
});

function getPillTopOffset(side, anchorY) {
  const collapsed = computeDockBounds(false, side, anchorY);
  const expanded = computeDockBounds(true, side, anchorY);
  return Math.max(
    6,
    Math.min(expanded.height - 118, collapsed.y + 15 - expanded.y)
  );
}

ipcMain.handle("pensiv:get-dock-config", (event) => {
  assertTrustedSender(event);
  const cfg = loadDockConfig();
  return {
    side: cfg.side,
    y: cfg.y,
    expanded: dockExpanded,
    pillTopOffset: getPillTopOffset(cfg.side, cfg.y),
  };
});

function setWindowBoundsCrossPlatform(win, bounds) {
  if (!win || win.isDestroyed()) return;
  win.setBounds(bounds);
}

ipcMain.handle("pensiv:set-dock-expanded", (event, expanded) => {
  assertTrustedSender(event);
  dockExpanded = Boolean(expanded);
  const cfg = loadDockConfig();
  const pillTopOffset = getPillTopOffset(cfg.side, cfg.y);
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    const bounds = computeDockBounds(dockExpanded, cfg.side, cfg.y);
    setWindowBoundsCrossPlatform(widgetWindow, bounds);
    if (dockExpanded) widgetWindow.focus();
  }
  return { side: cfg.side, expanded: dockExpanded, pillTopOffset };
});

ipcMain.handle("pensiv:drag-dock-move", (event, payload) => {
  assertTrustedSender(event);
  if (!widgetWindow || widgetWindow.isDestroyed() || !payload) return false;
  const point = { x: Math.round(payload.screenX ?? 0), y: Math.round(payload.screenY ?? 0) };
  const { workArea } = screen.getDisplayNearestPoint(point);
  const current = widgetWindow.getBounds();
  const rawX = Math.round(point.x - current.width / 2);
  const rawY = Math.round(point.y - (payload.offsetY ?? current.height / 2));
  const x = Math.min(workArea.x + workArea.width - current.width, Math.max(workArea.x, rawX));
  const y = Math.min(workArea.y + workArea.height - current.height - 8, Math.max(workArea.y + 8, rawY));
  widgetWindow.setPosition(x, y);
  return true;
});

ipcMain.handle("pensiv:drag-dock-end", (event, payload) => {
  assertTrustedSender(event);
  const point = {
    x: Math.round(payload?.screenX ?? 0),
    y: Math.round(payload?.screenY ?? 0),
  };
  const { workArea } = screen.getDisplayNearestPoint(point);
  const side = point.x < workArea.x + workArea.width / 2 ? "left" : "right";
  const current = widgetWindow && !widgetWindow.isDestroyed() ? widgetWindow.getBounds() : null;
  const rawY = current ? current.y : Math.round(point.y - DOCK_COLLAPSED_H / 2);
  const clampedY = Math.min(
    workArea.y + workArea.height - DOCK_COLLAPSED_H - 8,
    Math.max(workArea.y + 8, Math.round(rawY))
  );
  saveDockConfig({ side, y: clampedY });
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    const bounds = computeDockBounds(dockExpanded, side, clampedY);
    setWindowBoundsCrossPlatform(widgetWindow, bounds);
  }
  return { side, y: clampedY };
});

ipcMain.handle("pensiv:open-main-app", (event) => {
  assertTrustedSender(event);
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  } else {
    createWindow();
  }
  return true;
});

function getAutoStartEnabled() {
  if (process.platform === "linux") {
    return fs.existsSync(LINUX_AUTOSTART_FILE);
  }
  return Boolean(app.getLoginItemSettings({ args: ["--widget"] }).openAtLogin);
}

function setAutoStartEnabled(enabled) {
  if (process.platform === "linux") {
    try {
      if (enabled) {
        fs.mkdirSync(path.dirname(LINUX_AUTOSTART_FILE), { recursive: true });
        const execCmd = process.env.APPIMAGE ? `"${process.env.APPIMAGE}"` : `"${process.execPath}"`;
        const desktopEntry = [
          "[Desktop Entry]",
          "Type=Application",
          "Name=Pensiv Tasks Widget",
          "Comment=Pensiv floating desktop tasks widget",
          `Exec=${execCmd} --widget`,
          "Terminal=false",
          "X-GNOME-Autostart-enabled=true",
          "",
        ].join("\n");
        fs.writeFileSync(LINUX_AUTOSTART_FILE, desktopEntry, "utf8");
      } else if (fs.existsSync(LINUX_AUTOSTART_FILE)) {
        fs.unlinkSync(LINUX_AUTOSTART_FILE);
      }
      return getAutoStartEnabled();
    } catch (e) {
      console.error("Failed to update Linux autostart:", e);
      return getAutoStartEnabled();
    }
  }
  app.setLoginItemSettings({
    openAtLogin: Boolean(enabled),
    args: ["--widget"],
  });
  return getAutoStartEnabled();
}

ipcMain.handle("pensiv:get-auto-start", (event) => {
  assertTrustedSender(event);
  return getAutoStartEnabled();
});

ipcMain.handle("pensiv:set-auto-start", (event, enabled) => {
  assertTrustedSender(event);
  return setAutoStartEnabled(Boolean(enabled));
});

ipcMain.handle("pensiv:copy-text", (event, text) => {
  assertTrustedSender(event);
  if (typeof text !== "string") return false;
  clipboard.writeText(text);
  return true;
});

// ---------------------------------------------------------------------------
// Backup folders outside the home directory (e.g. D:\ or a shared dual-boot
// partition) must be approved by the user in the NATIVE folder dialog below.
// Page scripts can't forge that approval; the server reads the list from
// PENSIV_BACKUP_DIRS (same process) on every request.
// ---------------------------------------------------------------------------
let approvedDirs = [];

function publishApprovedDirs() {
  process.env.PENSIV_BACKUP_DIRS = JSON.stringify(approvedDirs);
}

function loadApprovedDirs() {
  try {
    const list = JSON.parse(fs.readFileSync(DIRS_FILE, "utf8"));
    approvedDirs = Array.isArray(list) ? list.filter((d) => typeof d === "string" && d).slice(-20) : [];
  } catch {
    approvedDirs = [];
  }
  publishApprovedDirs();
}

function approveDir(dir) {
  if (!approvedDirs.includes(dir)) {
    approvedDirs = [...approvedDirs, dir].slice(-20);
    try {
      fs.mkdirSync(path.dirname(DIRS_FILE), { recursive: true });
      fs.writeFileSync(DIRS_FILE, JSON.stringify(approvedDirs), { mode: 0o600 });
    } catch {
      /* still approved for this session */
    }
  }
  publishApprovedDirs();
}

ipcMain.handle("pensiv:choose-backup-dir", async (event) => {
  assertTrustedSender(event);
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "انتخاب پوشه‌ی پشتیبان / Choose backup folder",
    properties: ["openDirectory", "createDirectory"],
  });
  if (result.canceled || !result.filePaths[0]) return null;
  approveDir(result.filePaths[0]);
  return result.filePaths[0];
});

ipcMain.handle("pensiv:choose-music-dir", async (event) => {
  assertTrustedSender(event);
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "انتخاب پوشه موزیک / Choose music folder",
    properties: ["openDirectory"],
  });
  if (result.canceled || !result.filePaths[0]) return null;
  approveDir(result.filePaths[0]);
  return result.filePaths[0];
});

// ---------------------------------------------------------------------------
// session / webContents hardening
// ---------------------------------------------------------------------------
function hardenSession() {
  const ses = session.defaultSession;
  // Deny every permission except notifications for our own origin.
  ses.setPermissionRequestHandler((wc, permission, callback) => {
    const allowed = permission === "notifications" || permission === "clipboard-sanitized-write";
    callback(allowed && isAppUrl(wc.getURL()));
  });
  ses.setPermissionCheckHandler((_wc, permission, origin) => {
    const allowed = permission === "notifications" || permission === "clipboard-sanitized-write";
    return allowed && origin === APP_ORIGIN;
  });
}

app.on("web-contents-created", (_event, contents) => {
  contents.on("will-attach-webview", (e) => e.preventDefault());
  contents.on("will-navigate", (e, url) => {
    if (!isAppUrl(url)) e.preventDefault();
  });
  contents.on("will-redirect", (e, url) => {
    if (!isAppUrl(url)) e.preventDefault();
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (!isAppUrl(url)) openExternalSafe(url);
    return { action: "deny" };
  });
});

// ---------------------------------------------------------------------------
// server start-up + identity check
// ---------------------------------------------------------------------------
function isPortFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.once("listening", () => s.close(() => resolve(true)));
    s.listen(port, "127.0.0.1");
  });
}

async function findFreePort(startPort = 3000, maxPort = 3100) {
  for (let p = startPort; p <= maxPort; p++) {
    if (await isPortFree(p)) return p;
  }
  return null;
}

function pingOurServer() {
  return new Promise((resolve) => {
    const req = http.get(
      { host: "127.0.0.1", port: PORT, path: "/api/ping", headers: { "x-pensiv-token": LOCAL_TOKEN }, timeout: 1500 },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (d) => {
          body += d;
          if (body.length > 4096) req.destroy();
        });
        res.on("end", () => {
          try {
            resolve(res.statusCode === 200 && JSON.parse(body).proof === EXPECTED_PROOF);
          } catch {
            resolve(false);
          }
        });
      }
    );
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve(false));
  });
}

async function waitForOurServer(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await pingOurServer()) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

function startServer() {
  process.env.PENSIV_PORT = String(PORT);
  process.env.PENSIV_LOCAL_TOKEN = LOCAL_TOKEN;
  process.env.PENSIV_STATE_FILE = STATE_FILE;
  globalThis.__pensivNotifyMcpStateUpdated = () => broadcastStateUpdated();
  // Same Node runtime as Electron — no separate process. The module calls app.listen() itself.
  require(path.join(__dirname, "dist", "server.cjs"));
}

function failAndQuit() {
  dialog.showErrorBox(
    "Pensiv",
    `هیچ پورت آزادی برای اجرای سرور داخلی یافت نشد یا سرور پاسخ نداد.\nلطفاً برنامه‌های تداخل‌دار را ببندید و Pensiv را دوباره اجرا کنید.\n\n` +
      `No available free port found (or the internal server failed to start).\nPlease close conflicting applications and start Pensiv again.`
  );
  app.quit();
}

// ---------------------------------------------------------------------------
// window
// ---------------------------------------------------------------------------
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    icon: path.join(__dirname, "build-resources", "icon.png"),
    title: "Pensiv",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false,
      webviewTag: false,
      allowRunningInsecureContent: false,
      preload: path.join(__dirname, "preload.cjs"),
      additionalArguments: [`--pensiv-token=${LOCAL_TOKEN}`],
    },
  });
  mainWindow.loadURL(APP_ORIGIN);
  mainWindow.maximize();
  mainWindow.once("ready-to-show", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.maximize();
    }
  });
  mainWindow.on("close", (e) => {
    if (!isQuitting && tray) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function createOrFocusWidgetWindow() {
  const cfg = loadDockConfig();
  const bounds = computeDockBounds(dockExpanded, cfg.side, cfg.y);

  if (widgetWindow && !widgetWindow.isDestroyed()) {
    if (widgetWindow.isMinimized()) widgetWindow.restore();
    widgetWindow.setBounds(bounds);
    widgetWindow.show();
    return;
  }
  widgetWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    icon: path.join(__dirname, "build-resources", "icon.png"),
    title: "Pensiv Edge Dock",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false,
      webviewTag: false,
      allowRunningInsecureContent: false,
      preload: path.join(__dirname, "preload.cjs"),
      additionalArguments: [`--pensiv-token=${LOCAL_TOKEN}`],
    },
  });
  try {
    widgetWindow.setAlwaysOnTop(true, "floating");
    widgetWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  } catch {}
  widgetWindow.loadURL(`${APP_ORIGIN}/?widget=tasks`);
  widgetWindow.on("closed", () => {
    dockExpanded = false;
    widgetWindow = null;
  });
}

function createTray() {
  try {
    const iconPath = path.join(__dirname, "build-resources", "icon.png");
    const icon = nativeImage.createFromPath(iconPath).resize({ width: 22, height: 22 });
    tray = new Tray(icon);
    tray.setToolTip("Pensiv — Second Brain & Tasks");
    const menu = Menu.buildFromTemplate([
      {
        label: "باز کردن پنسیو (Open Pensiv)",
        click: () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
          } else {
            createWindow();
          }
        },
      },
      {
        label: "ویجت تسک‌های امروز (Task Widget)",
        click: () => {
          if (widgetWindow && !widgetWindow.isDestroyed() && widgetWindow.isVisible()) {
            widgetWindow.close();
          } else {
            createOrFocusWidgetWindow();
          }
        },
      },
      { type: "separator" },
      {
        label: "خروج (Quit)",
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
    tray.on("click", () => {
      createOrFocusWidgetWindow();
    });
  } catch (e) {
    console.warn("Tray initialization skipped:", e);
  }
}

async function start() {
  const freePort = await findFreePort(3000, 3100);
  if (!freePort) return failAndQuit();
  PORT = freePort;
  APP_ORIGIN = `http://127.0.0.1:${PORT}`;

  hardenSession();
  loadApprovedDirs();
  startServer();
  if (!(await waitForOurServer())) return failAndQuit();
  if (START_AS_WIDGET) {
    createOrFocusWidgetWindow();
  } else {
    createWindow();
  }
  createTray();

  app.on("activate", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    } else if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    if (argv && argv.includes("--widget")) {
      createOrFocusWidgetWindow();
      return;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    } else {
      createWindow();
    }
  });
  app.whenReady().then(start);
}

app.on("before-quit", () => {
  isQuitting = true;
});

app.on("window-all-closed", () => {
  if ((isQuitting || !tray) && process.platform !== "darwin") {
    app.quit();
  }
});
