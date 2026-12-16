/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppState } from '../types';
import { apiFetch } from './secureKey';

export interface DirectoryBackupItem {
  name: string;
  size: number;
  mtime: number;
  mtimeISO: string;
  isLatestPointer?: boolean;
}

export interface DirectorySyncStatus {
  ok: boolean;
  directory: string;
  exists: boolean;
  filesCount: number;
  latestBackup?: DirectoryBackupItem | null;
  backups?: DirectoryBackupItem[];
  error?: string;
}

export interface LatestBackupResponse {
  ok: boolean;
  notFound?: boolean;
  state?: AppState;
  metadata?: {
    exportedAt: string;
    reason?: string;
    platform?: string;
  };
  filename?: string;
  directory?: string;
  mtime?: number;
  mtimeISO?: string;
  size?: number;
  message?: string;
}

/**
 * Fetch backup directory status and list of backups
 */
export async function fetchDirectorySyncStatus(dirPath?: string): Promise<DirectorySyncStatus> {
  try {
    const url = new URL('/api/sync/status', window.location.origin);
    if (dirPath && dirPath.trim()) {
      url.searchParams.set('dir', dirPath.trim());
    }
    const res = await apiFetch(url.toString());
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } catch (err: any) {
    return {
      ok: false,
      directory: dirPath || '',
      exists: false,
      filesCount: 0,
      error: err.message
    };
  }
}

/**
 * Fetch the latest backup state from the configured directory
 */
export async function fetchLatestDirectoryBackup(dirPath?: string): Promise<LatestBackupResponse> {
  try {
    const url = new URL('/api/sync/latest', window.location.origin);
    if (dirPath && dirPath.trim()) {
      url.searchParams.set('dir', dirPath.trim());
    }
    const res = await apiFetch(url.toString());
    return await res.json();
  } catch (err: any) {
    return {
      ok: false,
      message: err.message
    };
  }
}

/**
 * Save current state to the configured directory
 */
export async function saveBackupToDirectory(
  state: AppState,
  dirPath?: string,
  reason: 'manual' | 'auto_sync' | 'exit' | 'live_sync' = 'auto_sync'
): Promise<{ ok: boolean; message?: string; directory?: string; filename?: string; savedAt?: string }> {
  try {
    const res = await apiFetch('/api/sync/save', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        state,
        dir: dirPath,
        reason
      })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `HTTP ${res.status}`);
    }

    return await res.json();
  } catch (err: any) {
    return {
      ok: false,
      message: err.message
    };
  }
}

/**
 * Send backup on window unload / exit
 * Uses navigator.sendBeacon or fetch with keepalive: true
 */
export function sendBackupOnExit(state: AppState, dirPath?: string): boolean {
  try {
    const payload = JSON.stringify({
      state,
      dir: dirPath,
      reason: 'exit'
    });

    // keepalive fetch instead of sendBeacon: sendBeacon cannot carry the
    // x-pensiv-token header that every /api/* call now requires.
    apiFetch('/api/sync/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true
    }).catch(() => {});
    return true;
  } catch (err) {
    console.warn('sendBackupOnExit error:', err);
    return false;
  }
}

// ==========================================
// BROWSER FILE SYSTEM ACCESS API (OPTIONAL)
// ==========================================

const IDB_NAME = 'Pensiv_DirectorySync_DB';
const IDB_STORE = 'handles';
const IDB_KEY = 'chosen_directory_handle';

function openSyncIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveLocalDirectoryHandle(handle: any): Promise<void> {
  try {
    const db = await openSyncIdb();
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
  } catch (e) {
    console.warn('Failed to store directory handle in IDB:', e);
  }
}

export async function getStoredLocalDirectoryHandle(): Promise<any | null> {
  try {
    const db = await openSyncIdb();
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

/**
 * Lets the user pick a folder on their device using File System Access API
 */
export async function promptDirectoryPicker(): Promise<{ handle: any; name: string } | null> {
  if (!isFileSystemAccessSupported()) return null;
  try {
    const handle = await (window as any).showDirectoryPicker({
      mode: 'readwrite'
    });
    await saveLocalDirectoryHandle(handle);
    return { handle, name: handle.name };
  } catch (e) {
    // User cancelled or denied permission
    return null;
  }
}

/**
 * Write backup directly into a browser-selected directory handle
 */
export async function writeBackupToDirectoryHandle(dirHandle: any, state: AppState): Promise<boolean> {
  try {
    const fileHandle = await dirHandle.getFileHandle('pensiv_latest_backup.json', { create: true });
    const writable = await fileHandle.createWritable();
    const payload = JSON.stringify({
      app: 'Pensiv Second Brain',
      exportedAt: new Date().toISOString(),
      reason: 'browser_fs_sync',
      state
    }, null, 2);
    await writable.write(payload);
    await writable.close();
    return true;
  } catch (err) {
    console.warn('writeBackupToDirectoryHandle error:', err);
    return false;
  }
}

/**
 * Read backup from a browser-selected directory handle
 */
export async function readBackupFromDirectoryHandle(dirHandle: any): Promise<AppState | null> {
  try {
    const fileHandle = await dirHandle.getFileHandle('pensiv_latest_backup.json');
    const file = await fileHandle.getFile();
    const text = await file.text();
    const parsed = JSON.parse(text);
    return parsed.state || parsed;
  } catch (err) {
    console.warn('readBackupFromDirectoryHandle error:', err);
    return null;
  }
}
