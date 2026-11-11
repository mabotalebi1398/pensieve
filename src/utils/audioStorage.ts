/**
 * Persistent IndexedDB Storage for Offline Audio Tracks & MindMap Audio/Voice
 */

const DB_NAME = 'pensiv_audio_vault_db';
const DB_VERSION = 1;
const TRACKS_STORE = 'offline_tracks';
const RESOURCES_STORE = 'mindmap_audio';

interface StoredAudioItem {
  id: string;
  blob: Blob;
  name: string;
  type: string;
  size: number;
  updatedAt: number;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB is not supported in this environment'));
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(TRACKS_STORE)) {
        db.createObjectStore(TRACKS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(RESOURCES_STORE)) {
        db.createObjectStore(RESOURCES_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// In-memory cache for ObjectURLs to prevent memory leaks and allow synchronous retrieval
const objectUrlCache = new Map<string, string>();

/**
 * Save an audio file / Blob to IndexedDB for offline persistence
 */
export async function saveAudioToOfflineStorage(id: string, fileOrBlob: Blob, name: string): Promise<string> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      const store = tx.objectStore(TRACKS_STORE);

      const record: StoredAudioItem = {
        id,
        blob: fileOrBlob,
        name,
        type: fileOrBlob.type || 'audio/mpeg',
        size: fileOrBlob.size,
        updatedAt: Date.now(),
      };

      const request = store.put(record);

      request.onsuccess = () => {
        // Revoke previous URL if any
        if (objectUrlCache.has(id)) {
          URL.revokeObjectURL(objectUrlCache.get(id)!);
        }
        const objUrl = URL.createObjectURL(fileOrBlob);
        objectUrlCache.set(id, objUrl);
        resolve(objUrl);
      };

      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error('Error saving audio to IndexedDB:', err);
    // Fallback to memory blob URL
    const objUrl = URL.createObjectURL(fileOrBlob);
    objectUrlCache.set(id, objUrl);
    return objUrl;
  }
}

/**
 * Get an offline audio ObjectURL from IndexedDB
 */
export async function getAudioFromOfflineStorage(id: string): Promise<string | null> {
  if (objectUrlCache.has(id)) {
    return objectUrlCache.get(id)!;
  }

  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(TRACKS_STORE, 'readonly');
      const store = tx.objectStore(TRACKS_STORE);
      const request = store.get(id);

      request.onsuccess = () => {
        const item = request.result as StoredAudioItem | undefined;
        if (item && item.blob) {
          const objUrl = URL.createObjectURL(item.blob);
          objectUrlCache.set(id, objUrl);
          resolve(objUrl);
        } else {
          resolve(null);
        }
      };

      request.onerror = () => resolve(null);
    });
  } catch (err) {
    console.error('Error getting audio from IndexedDB:', err);
    return null;
  }
}

/**
 * Restore all offline tracks URLs into the track objects
 */
export async function restoreAllOfflineTrackUrls<T extends { id: string; url: string; isOffline?: boolean }>(
  tracks: T[]
): Promise<T[]> {
  const updated = await Promise.all(
    tracks.map(async (track) => {
      if (track.isOffline || track.url.startsWith('blob:') || track.url.startsWith('offline:')) {
        const liveUrl = await getAudioFromOfflineStorage(track.id);
        if (liveUrl) {
          return { ...track, url: liveUrl, isOffline: true };
        }
      }
      return track;
    })
  );
  return updated;
}

/**
 * Delete audio from offline store
 */
export async function removeAudioFromOfflineStorage(id: string): Promise<boolean> {
  try {
    if (objectUrlCache.has(id)) {
      URL.revokeObjectURL(objectUrlCache.get(id)!);
      objectUrlCache.delete(id);
    }

    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      const store = tx.objectStore(TRACKS_STORE);
      const request = store.delete(id);

      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
    });
  } catch (err) {
    console.error('Error deleting audio from IndexedDB:', err);
    return false;
  }
}

/**
 * Get summary of offline storage (file count, total bytes)
 */
export async function getOfflineStorageStats(): Promise<{ count: number; totalBytes: number; items: { id: string; name: string; size: number; date: number }[] }> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(TRACKS_STORE, 'readonly');
      const store = tx.objectStore(TRACKS_STORE);
      const request = store.getAll();

      request.onsuccess = () => {
        const records = (request.result as StoredAudioItem[]) || [];
        let totalBytes = 0;
        const items = records.map(r => {
          totalBytes += r.size || 0;
          return {
            id: r.id,
            name: r.name || 'بدون نام',
            size: r.size || 0,
            date: r.updatedAt || Date.now(),
          };
        });
        resolve({ count: records.length, totalBytes, items });
      };

      request.onerror = () => resolve({ count: 0, totalBytes: 0, items: [] });
    });
  } catch {
    return { count: 0, totalBytes: 0, items: [] };
  }
}

/**
 * Save MindMap voice/audio recording to IndexedDB
 */
export async function saveMindMapAudio(id: string, blob: Blob, name: string): Promise<string> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(RESOURCES_STORE, 'readwrite');
      const store = tx.objectStore(RESOURCES_STORE);

      const record: StoredAudioItem = {
        id,
        blob,
        name,
        type: blob.type || 'audio/webm',
        size: blob.size,
        updatedAt: Date.now(),
      };

      const request = store.put(record);
      request.onsuccess = () => {
        const objUrl = URL.createObjectURL(blob);
        resolve(objUrl);
      };
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    return URL.createObjectURL(blob);
  }
}

export async function getMindMapAudio(id: string): Promise<string | null> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(RESOURCES_STORE, 'readonly');
      const store = tx.objectStore(RESOURCES_STORE);
      const request = store.get(id);

      request.onsuccess = () => {
        const item = request.result as StoredAudioItem | undefined;
        if (item && item.blob) {
          resolve(URL.createObjectURL(item.blob));
        } else {
          resolve(null);
        }
      };
      request.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}
