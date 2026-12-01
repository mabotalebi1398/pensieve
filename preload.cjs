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
});
