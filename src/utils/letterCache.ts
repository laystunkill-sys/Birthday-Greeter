import { CloudKeepsakeFields } from '../firebase/keepsakeService';
import { MemorySlide } from '../types/birthday';

const DB_NAME = 'keepsake_local_cache_v1';
const DB_VERSION = 1;
const STORE_LETTERS = 'letters';
const STORE_PHOTOS = 'photos';
const STORE_AUDIO = 'audio';

export interface CachedLetterEntry {
  letterId: string;
  exists: boolean;
  data: Partial<CloudKeepsakeFields> | null;
  savedAtMs: number;
}

export interface CachedPhotosEntry {
  letterId: string;
  signature: string;
  memories: MemorySlide[];
  cloudIds: string[];
  savedAtMs: number;
}

export interface CachedAudioEntry {
  letterId: string;
  uploadId: string;
  fileName: string;
  mimeType: string;
  buffer: ArrayBuffer;
  savedAtMs: number;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_LETTERS)) {
          db.createObjectStore(STORE_LETTERS, { keyPath: 'letterId' });
        }
        if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
          db.createObjectStore(STORE_PHOTOS, { keyPath: 'letterId' });
        }
        if (!db.objectStoreNames.contains(STORE_AUDIO)) {
          db.createObjectStore(STORE_AUDIO, { keyPath: 'letterId' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getCachedLetter(letterId: string): Promise<CachedLetterEntry | null> {
  return idbGet<CachedLetterEntry>(STORE_LETTERS, letterId);
}

export function setCachedLetter(
  letterId: string,
  exists: boolean,
  data: Partial<CloudKeepsakeFields> | null
): Promise<void> {
  return idbPut<CachedLetterEntry>(STORE_LETTERS, {
    letterId,
    exists,
    data,
    savedAtMs: Date.now(),
  });
}

export function getCachedPhotos(letterId: string): Promise<CachedPhotosEntry | null> {
  return idbGet<CachedPhotosEntry>(STORE_PHOTOS, letterId);
}

export function setCachedPhotos(
  letterId: string,
  signature: string,
  memories: MemorySlide[],
  cloudIds: string[]
): Promise<void> {
  return idbPut<CachedPhotosEntry>(STORE_PHOTOS, {
    letterId,
    signature,
    memories,
    cloudIds,
    savedAtMs: Date.now(),
  });
}

export function getCachedAudio(letterId: string): Promise<CachedAudioEntry | null> {
  return idbGet<CachedAudioEntry>(STORE_AUDIO, letterId);
}

export function setCachedAudio(
  letterId: string,
  entry: Omit<CachedAudioEntry, 'letterId' | 'savedAtMs'>
): Promise<void> {
  return idbPut<CachedAudioEntry>(STORE_AUDIO, {
    letterId,
    ...entry,
    savedAtMs: Date.now(),
  });
}

export async function deleteCachedLetterAssets(letterId: string): Promise<void> {
  await Promise.all([
    idbDelete(STORE_LETTERS, letterId),
    idbDelete(STORE_PHOTOS, letterId),
    idbDelete(STORE_AUDIO, letterId),
  ]);
}
