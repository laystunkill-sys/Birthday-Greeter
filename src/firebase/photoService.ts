import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { DEFAULT_BIRTHDAY_CONFIG } from '../data/defaultData';
import { MemorySlide } from '../types/birthday';
import { db, handleFirestoreError, OperationType } from './config';

const KEEPSAKES_COLLECTION = 'keepsakes';
const PRIMARY_DOC_ID = 'primary';
const PHOTO_META_COLLECTION = 'photoMeta';
const PHOTO_META_DOC_ID = 'current';
const PHOTOS_COLLECTION = 'photos';

// Exact limits mirrored verbatim from firebase-blueprint.json & firestore.rules
export const MAX_CLOUD_PHOTOS = 20;
export const MAX_PHOTO_DATA_URL_CHARS = 750_000;
const SAFE_PHOTO_DATA_URL_CHARS = 680_000;
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,/;

export interface PhotoMetaItem {
  id: string;
  kind: 'builtin' | 'cloud';
  title: string;
  date: string;
  location: string;
  caption: string;
}

interface CloudPhotoMetaDoc {
  ownerId: string;
  items: PhotoMetaItem[];
}

interface CloudPhotoDoc {
  ownerId: string;
  mimeType: string;
  dataUrl: string;
}

const BUILTIN_IMAGE_MAP = new Map<string, string>(
  DEFAULT_BIRTHDAY_CONFIG.memories.map((m) => [m.id, m.imageUrl])
);

const clampStr = (value: string, maxLen: number): string => {
  const safe = typeof value === 'string' ? value : '';
  return safe.length > maxLen ? safe.slice(0, maxLen) : safe;
};

const makeValidPhotoId = (seed?: string): string => {
  if (seed && VALID_ID_REGEX.test(seed) && !BUILTIN_IMAGE_MAP.has(seed)) {
    return seed;
  }
  return `p_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
};

function reencodeDataUrl(
  dataUrl: string,
  maxDimension: number,
  quality: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Could not decode photo for compression.'));
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable.'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.src = dataUrl;
  });
}

/**
 * Guarantees a photo data URL matches the Firestore MIME allowlist and fits cleanly
 * under the 750KB document cap while staying crisp on mobile and desktop screens.
 */
export async function ensurePhotoFitsCloudLimit(dataUrl: string): Promise<{
  dataUrl: string;
  mimeType: string;
}> {
  if (
    VALID_IMAGE_DATA_URL_REGEX.test(dataUrl) &&
    dataUrl.length <= SAFE_PHOTO_DATA_URL_CHARS
  ) {
    const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,/);
    return {
      dataUrl,
      mimeType: match?.[1] || 'image/jpeg',
    };
  }

  const attempts: Array<[number, number]> = [
    [1200, 0.78],
    [1024, 0.72],
    [860, 0.65],
    [720, 0.56],
  ];

  let latest = dataUrl;
  for (const [maxDim, quality] of attempts) {
    latest = await reencodeDataUrl(latest, maxDim, quality);
    if (latest.length <= SAFE_PHOTO_DATA_URL_CHARS) {
      return { dataUrl: latest, mimeType: 'image/jpeg' };
    }
  }

  if (latest.length > MAX_PHOTO_DATA_URL_CHARS) {
    throw new Error('This photo is still too large to save online. Please pick a smaller image.');
  }
  return { dataUrl: latest, mimeType: 'image/jpeg' };
}

/**
 * Uploads a single compressed photo document to /keepsakes/primary/photos/{photoId}.
 */
export async function uploadPhotoToCloud(
  ownerId: string,
  rawDataUrl: string,
  preferredId?: string
): Promise<{ photoId: string; dataUrl: string }> {
  const { dataUrl, mimeType } = await ensurePhotoFitsCloudLimit(rawDataUrl);
  const photoId = makeValidPhotoId(preferredId);
  const photoPath = `${KEEPSAKES_COLLECTION}/${PRIMARY_DOC_ID}/${PHOTOS_COLLECTION}/${photoId}`;

  try {
    await setDoc(doc(db, KEEPSAKES_COLLECTION, PRIMARY_DOC_ID, PHOTOS_COLLECTION, photoId), {
      ownerId,
      mimeType,
      dataUrl,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, photoPath);
  }

  return { photoId, dataUrl };
}

function toMetaItem(memory: MemorySlide): PhotoMetaItem | null {
  const isBuiltin = BUILTIN_IMAGE_MAP.has(memory.id) && !memory.imageUrl.startsWith('data:');
  if (isBuiltin) {
    return {
      id: memory.id,
      kind: 'builtin',
      title: clampStr(memory.title, 140),
      date: clampStr(memory.date, 60),
      location: clampStr(memory.location, 120),
      caption: clampStr(memory.caption, 500),
    };
  }

  if (!VALID_ID_REGEX.test(memory.id)) {
    return null;
  }

  return {
    id: memory.id,
    kind: 'cloud',
    title: clampStr(memory.title, 140),
    date: clampStr(memory.date, 60),
    location: clampStr(memory.location, 120),
    caption: clampStr(memory.caption, 500),
  };
}

/**
 * Saves the ordered slideshow manifest and cleans up any deleted cloud photo documents.
 */
export async function savePhotoManifestToCloud(
  ownerId: string,
  memories: MemorySlide[],
  existsInCloud: boolean,
  previousCloudIds: string[] = []
): Promise<{ exists: boolean; cloudIds: string[] }> {
  const items: PhotoMetaItem[] = [];
  const nextCloudIds: string[] = [];

  for (const memory of memories) {
    if (items.length >= MAX_CLOUD_PHOTOS) break;
    const item = toMetaItem(memory);
    if (!item) continue;
    items.push(item);
    if (item.kind === 'cloud') {
      nextCloudIds.push(item.id);
    }
  }

  const metaPath = `${KEEPSAKES_COLLECTION}/${PRIMARY_DOC_ID}/${PHOTO_META_COLLECTION}/${PHOTO_META_DOC_ID}`;
  const metaRef = doc(
    db,
    KEEPSAKES_COLLECTION,
    PRIMARY_DOC_ID,
    PHOTO_META_COLLECTION,
    PHOTO_META_DOC_ID
  );

  let actuallyExists = existsInCloud;
  try {
    const existingSnap = await getDoc(metaRef);
    actuallyExists = existingSnap.exists();
  } catch {
    // Fall back to caller hint if pre-check fails
  }

  try {
    if (!actuallyExists) {
      await setDoc(metaRef, {
        ownerId,
        items,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(metaRef, {
        items,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      actuallyExists ? OperationType.UPDATE : OperationType.CREATE,
      metaPath
    );
  }

  // Best-effort cleanup for cloud photos that were deleted from the slideshow
  const activeSet = new Set(nextCloudIds);
  for (const oldId of previousCloudIds) {
    if (!activeSet.has(oldId) && VALID_ID_REGEX.test(oldId)) {
      void deleteDoc(
        doc(db, KEEPSAKES_COLLECTION, PRIMARY_DOC_ID, PHOTOS_COLLECTION, oldId)
      ).catch(() => {});
    }
  }

  return { exists: true, cloudIds: nextCloudIds };
}

/**
 * Loads the published slideshow manifest and fetches every referenced cloud photo
 * by exact ID (no sign-in required for the receiver, no collection listing).
 */
export async function loadCloudPhotos(): Promise<{
  exists: boolean;
  memories: MemorySlide[] | null;
  cloudIds: string[];
}> {
  const metaPath = `${KEEPSAKES_COLLECTION}/${PRIMARY_DOC_ID}/${PHOTO_META_COLLECTION}/${PHOTO_META_DOC_ID}`;
  let meta: CloudPhotoMetaDoc | null = null;

  try {
    const snap = await getDoc(
      doc(db, KEEPSAKES_COLLECTION, PRIMARY_DOC_ID, PHOTO_META_COLLECTION, PHOTO_META_DOC_ID)
    );
    if (!snap.exists()) {
      return { exists: false, memories: null, cloudIds: [] };
    }
    meta = snap.data() as CloudPhotoMetaDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, metaPath);
  }

  if (!meta || !Array.isArray(meta.items)) {
    return { exists: true, memories: null, cloudIds: [] };
  }

  const boundedItems = meta.items.slice(0, MAX_CLOUD_PHOTOS);
  const resolved = await Promise.all(
    boundedItems.map(async (item): Promise<{ slide: MemorySlide | null; cloudId?: string }> => {
      if (!item || typeof item.id !== 'string' || !VALID_ID_REGEX.test(item.id)) {
        return { slide: null };
      }

      if (item.kind === 'builtin') {
        const bundledUrl = BUILTIN_IMAGE_MAP.get(item.id);
        if (!bundledUrl) return { slide: null };
        return {
          slide: {
            id: item.id,
            imageUrl: bundledUrl,
            title: typeof item.title === 'string' ? item.title : '',
            date: typeof item.date === 'string' ? item.date : '',
            location: typeof item.location === 'string' ? item.location : '',
            caption: typeof item.caption === 'string' ? item.caption : '',
          },
        };
      }

      if (item.kind === 'cloud') {
        try {
          const photoSnap = await getDoc(
            doc(db, KEEPSAKES_COLLECTION, PRIMARY_DOC_ID, PHOTOS_COLLECTION, item.id)
          );
          if (!photoSnap.exists()) return { slide: null };
          const data = photoSnap.data() as Partial<CloudPhotoDoc>;
          if (typeof data.dataUrl !== 'string' || !data.dataUrl.startsWith('data:image/')) {
            return { slide: null };
          }
          return {
            cloudId: item.id,
            slide: {
              id: item.id,
              imageUrl: data.dataUrl,
              title: typeof item.title === 'string' ? item.title : '',
              date: typeof item.date === 'string' ? item.date : '',
              location: typeof item.location === 'string' ? item.location : '',
              caption: typeof item.caption === 'string' ? item.caption : '',
            },
          };
        } catch {
          return { slide: null };
        }
      }

      return { slide: null };
    })
  );

  const memories: MemorySlide[] = [];
  const cloudIds: string[] = [];
  for (const entry of resolved) {
    if (entry.slide) {
      memories.push(entry.slide);
      if (entry.cloudId) cloudIds.push(entry.cloudId);
    }
  }

  return { exists: true, memories, cloudIds };
}

/**
 * One-time helper to upload any legacy localStorage data-URL photos already present
 * on the owner's browser so they immediately appear on the receiver's device too.
 */
export async function syncLocalDataPhotosToCloud(
  ownerId: string,
  memories: MemorySlide[],
  onProgress?: (uploaded: number, total: number) => void
): Promise<{ memories: MemorySlide[]; cloudIds: string[] }> {
  const limited = memories.slice(0, MAX_CLOUD_PHOTOS);
  const toUpload = limited.filter((m) => m.imageUrl.startsWith('data:'));
  let done = 0;

  const updated: MemorySlide[] = [];
  for (const memory of limited) {
    if (memory.imageUrl.startsWith('data:')) {
      const { photoId, dataUrl } = await uploadPhotoToCloud(ownerId, memory.imageUrl, memory.id);
      done += 1;
      onProgress?.(done, toUpload.length);
      updated.push({
        ...memory,
        id: photoId,
        imageUrl: dataUrl,
      });
    } else {
      updated.push(memory);
    }
  }

  const saved = await savePhotoManifestToCloud(ownerId, updated, false, []);
  return { memories: updated, cloudIds: saved.cloudIds };
}
