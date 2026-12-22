/**
 * Bridge to the secure APIs exposed by electron.cjs / preload.cjs.
 *
 * The Gemini API key lives in the OS credential store (Electron safeStorage),
 * NOT in localStorage / AppState, so it never ends up in JSON backups or
 * Google Drive sync. Calls to our own local server also carry the per-launch
 * token. Outside Electron (e.g. `vite dev` in a browser tab) these degrade
 * gracefully to no-ops.
 */

declare global {
  interface Window {
    pensivInternal?: { localToken: string };
    pensivSecure?: {
      getApiKey: () => Promise<string>;
      setApiKey: (key: string) => Promise<boolean>;
      clearApiKey: () => Promise<boolean>;
      chooseBackupDir: () => Promise<string | null>;
      chooseMusicDir: () => Promise<string | null>;
      getPersistentState: () => Promise<string | null>;
      setPersistentState: (jsonStr: string) => Promise<boolean>;
      openTaskWidget: () => Promise<boolean>;
      closeTaskWidget: () => Promise<boolean>;
      toggleWidgetPin: () => Promise<boolean>;
      getDockConfig: () => Promise<{ side: 'left' | 'right'; y: number | null; expanded: boolean; pillTopOffset?: number }>;
      setDockExpanded: (expanded: boolean) => Promise<{ side: 'left' | 'right'; expanded: boolean; pillTopOffset?: number }>;
      dragDockMove: (payload: { screenX: number; screenY: number; offsetY: number }) => Promise<boolean>;
      dragDockEnd: (payload: { screenX: number; screenY: number; offsetY: number }) => Promise<{ side: 'left' | 'right'; y: number }>;
      openMainApp: () => Promise<boolean>;
      getAutoStart: () => Promise<boolean>;
      setAutoStart: (enabled: boolean) => Promise<boolean>;
      copyText: (text: string) => Promise<boolean>;
      onStateUpdated: (callback: () => void) => () => void;
    };
  }
}

export async function getGeminiApiKey(): Promise<string> {
  if (window.pensivSecure) {
    try {
      return (await window.pensivSecure.getApiKey()) || '';
    } catch {
      return '';
    }
  }
  return '';
}

export async function setGeminiApiKey(key: string): Promise<void> {
  if (window.pensivSecure) await window.pensivSecure.setApiKey(key);
}

export async function clearGeminiApiKey(): Promise<void> {
  if (window.pensivSecure) await window.pensivSecure.clearApiKey();
}

/** Native OS folder dialog (desktop app only). Resolves to the approved absolute path, or null. */
export async function chooseBackupDirNative(): Promise<string | null> {
  if (!window.pensivSecure?.chooseBackupDir) return null;
  try {
    return await window.pensivSecure.chooseBackupDir();
  } catch {
    return null;
  }
}

/** Native OS music folder dialog (desktop app only). Resolves to the selected music directory path, or null. */
export async function chooseMusicDirNative(): Promise<string | null> {
  if (!window.pensivSecure?.chooseMusicDir) return null;
  try {
    return await window.pensivSecure.chooseMusicDir();
  } catch {
    return null;
  }
}

/** Native state persistence (works seamlessly across dynamic port allocations) */
export async function getPersistentStateNative(): Promise<string | null> {
  if (!window.pensivSecure?.getPersistentState) return null;
  try {
    return await window.pensivSecure.getPersistentState();
  } catch {
    return null;
  }
}

export async function setPersistentStateNative(jsonStr: string): Promise<boolean> {
  if (!window.pensivSecure?.setPersistentState) return false;
  try {
    return await window.pensivSecure.setPersistentState(jsonStr);
  } catch {
    return false;
  }
}

export async function openTaskWidgetNative(): Promise<boolean> {
  if (!window.pensivSecure?.openTaskWidget) return false;
  try {
    return await window.pensivSecure.openTaskWidget();
  } catch {
    return false;
  }
}

export async function closeTaskWidgetNative(): Promise<boolean> {
  if (!window.pensivSecure?.closeTaskWidget) return false;
  try {
    return await window.pensivSecure.closeTaskWidget();
  } catch {
    return false;
  }
}

export async function toggleWidgetPinNative(): Promise<boolean> {
  if (!window.pensivSecure?.toggleWidgetPin) return false;
  try {
    return await window.pensivSecure.toggleWidgetPin();
  } catch {
    return false;
  }
}

export async function getDockConfigNative(): Promise<{ side: 'left' | 'right'; y: number | null; expanded: boolean; pillTopOffset?: number }> {
  if (!window.pensivSecure?.getDockConfig) return { side: 'right', y: null, expanded: false, pillTopOffset: 15 };
  try {
    return await window.pensivSecure.getDockConfig();
  } catch {
    return { side: 'right', y: null, expanded: false, pillTopOffset: 15 };
  }
}

export async function setDockExpandedNative(expanded: boolean): Promise<{ side: 'left' | 'right'; expanded: boolean; pillTopOffset?: number }> {
  if (!window.pensivSecure?.setDockExpanded) return { side: 'right', expanded, pillTopOffset: 15 };
  try {
    return await window.pensivSecure.setDockExpanded(expanded);
  } catch {
    return { side: 'right', expanded, pillTopOffset: 15 };
  }
}

export async function dragDockMoveNative(payload: { screenX: number; screenY: number; offsetY: number }): Promise<boolean> {
  if (!window.pensivSecure?.dragDockMove) return false;
  try {
    return await window.pensivSecure.dragDockMove(payload);
  } catch {
    return false;
  }
}

export async function dragDockEndNative(payload: { screenX: number; screenY: number; offsetY: number }): Promise<{ side: 'left' | 'right'; y: number }> {
  if (!window.pensivSecure?.dragDockEnd) return { side: 'right', y: 200 };
  try {
    return await window.pensivSecure.dragDockEnd(payload);
  } catch {
    return { side: 'right', y: 200 };
  }
}

export async function openMainAppNative(): Promise<boolean> {
  if (!window.pensivSecure?.openMainApp) return false;
  try {
    return await window.pensivSecure.openMainApp();
  } catch {
    return false;
  }
}

export async function getAutoStartNative(): Promise<boolean> {
  if (!window.pensivSecure?.getAutoStart) return false;
  try {
    return await window.pensivSecure.getAutoStart();
  } catch {
    return false;
  }
}

export async function setAutoStartNative(enabled: boolean): Promise<boolean> {
  if (!window.pensivSecure?.setAutoStart) return false;
  try {
    return await window.pensivSecure.setAutoStart(enabled);
  } catch {
    return false;
  }
}

export async function copyTextNative(text: string): Promise<boolean> {
  if (window.pensivSecure?.copyText) {
    try {
      const ok = await window.pensivSecure.copyText(text);
      if (ok) return true;
    } catch {
      /* fall through to web clipboard */
    }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to execCommand */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function onStateUpdatedNative(callback: () => void): () => void {
  if (!window.pensivSecure?.onStateUpdated) return () => {};
  return window.pensivSecure.onStateUpdated(callback);
}

/** Per-launch token header required by every /api/* route of our local server. */
export function getLocalTokenHeaders(): Record<string, string> {
  const token = window.pensivInternal?.localToken;
  return token ? { 'x-pensiv-token': token } : {};
}

/** fetch() for our own /api/* routes: automatically adds the local token header. */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = { ...getLocalTokenHeaders(), ...((init.headers as Record<string, string>) || {}) };
  return fetch(input, { ...init, headers });
}
