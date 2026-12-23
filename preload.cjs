/**
 * Preload script (runs with contextIsolation + sandbox enabled).
 * Exposes only a narrow bridge — no Node, filesystem or process access:
 *
 *   window.pensivInternal.localToken  per-launch token for the "x-pensiv-token" header
 *   window.pensivSecure.getApiKey()   read the securely stored Gemini key
 *   window.pensivSecure.setApiKey(k)  store it
 *   window.pensivSecure.clearApiKey() remove it
 *   window.pensivSecure.chooseBackupDir() native folder dialog; returns the approved folder or null
 */
const { contextBridge, ipcRenderer } = require("electron");

function readTokenFromArgv() {
  const arg = process.argv.find((a) => a.startsWith("--pensiv-token="));
  return arg ? arg.slice("--pensiv-token=".length) : "";
}

contextBridge.exposeInMainWorld("pensivInternal", { localToken: readTokenFromArgv() });

contextBridge.exposeInMainWorld("pensivSecure", {
  getApiKey: () => ipcRenderer.invoke("pensiv:get-api-key"),
  setApiKey: (key) => ipcRenderer.invoke("pensiv:set-api-key", key),
  clearApiKey: () => ipcRenderer.invoke("pensiv:clear-api-key"),
  chooseBackupDir: () => ipcRenderer.invoke("pensiv:choose-backup-dir"),
  chooseMusicDir: () => ipcRenderer.invoke("pensiv:choose-music-dir"),
  getPersistentState: () => ipcRenderer.invoke("pensiv:get-persistent-state"),
  setPersistentState: (jsonStr) => ipcRenderer.invoke("pensiv:set-persistent-state", jsonStr),
  openTaskWidget: () => ipcRenderer.invoke("pensiv:open-task-widget"),
  closeTaskWidget: () => ipcRenderer.invoke("pensiv:close-task-widget"),
  toggleWidgetPin: () => ipcRenderer.invoke("pensiv:toggle-widget-pin"),
  getDockConfig: () => ipcRenderer.invoke("pensiv:get-dock-config"),
  setDockExpanded: (expanded) => ipcRenderer.invoke("pensiv:set-dock-expanded", expanded),
  sendLiveStatus: (payload) => ipcRenderer.invoke("pensiv:send-live-status", payload),
  getLiveStatus: () => ipcRenderer.invoke("pensiv:get-live-status"),
  sendPlayerControl: (action) => ipcRenderer.invoke("pensiv:player-control", action),
  onPlayerCommand: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, action) => callback(action);
    ipcRenderer.on("pensiv:player-command", listener);
    return () => ipcRenderer.removeListener("pensiv:player-command", listener);
  },
  onLiveStatus: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("pensiv:live-status", listener);
    return () => ipcRenderer.removeListener("pensiv:live-status", listener);
  },
  openMainApp: () => ipcRenderer.invoke("pensiv:open-main-app"),
  getAutoStart: () => ipcRenderer.invoke("pensiv:get-auto-start"),
  setAutoStart: (enabled) => ipcRenderer.invoke("pensiv:set-auto-start", enabled),
  copyText: (text) => ipcRenderer.invoke("pensiv:copy-text", text),
  onStateUpdated: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = () => callback();
    ipcRenderer.on("pensiv:state-updated", listener);
    return () => ipcRenderer.removeListener("pensiv:state-updated", listener);
  },
});
