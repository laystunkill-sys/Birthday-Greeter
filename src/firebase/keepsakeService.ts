import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AnimationTheme, BirthdayConfig, SongPresetId } from '../types/birthday';
import { db, handleFirestoreError, OperationType } from './config';

const KEEPSAKES_COLLECTION = 'keepsakes';
const OWNER_INDEXES_COLLECTION = 'ownerIndexes';
const OWNER_LETTERS_SUBCOLLECTION = 'letters';
export const DEFAULT_KEEPSAKE_ID = 'primary';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

// Exact limits mirrored verbatim from firebase-blueprint.json
const ALLOWED_SONGS: readonly SongPresetId[] = [
  'happy-birthday-piano',
  'golden-hour',
  'music-box',
  'sunny-celebration',
  'custom',
];

const ALLOWED_THEMES: readonly AnimationTheme[] = [
  'confetti',
  'lanterns',
  'starlight',
  'minimal',
];

const clampStr = (value: string, maxLen: number): string => {
  const safe = typeof value === 'string' ? value : '';
  return safe.length > maxLen ? safe.slice(0, maxLen) : safe;
};

const clampInterval = (value: number): number => {
  const rounded = Math.round(Number.isFinite(value) ? value : 7);
  return Math.max(3, Math.min(30, rounded));
};

const sanitizeSongId = (value: SongPresetId): SongPresetId =>
  ALLOWED_SONGS.includes(value) ? value : 'happy-birthday-piano';

const sanitizeTheme = (value: AnimationTheme): AnimationTheme =>
  ALLOWED_THEMES.includes(value) ? value : 'lanterns';

export function isValidKeepsakeId(id: string | null | undefined): id is string {
  return typeof id === 'string' && VALID_ID_REGEX.test(id);
}

/**
 * Reads the requested unique letter ID from `?letter=...` (falls back to `primary`
 * so Theya's original link continues working identically).
 */
export function getInitialKeepsakeIdFromUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_KEEPSAKE_ID;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('letter')?.trim();
  if (isValidKeepsakeId(raw)) {
    return raw;
  }
  return DEFAULT_KEEPSAKE_ID;
}

/**
 * Always produces a distinct, unmistakable unique URL for every single letter.
 */
export function buildLetterShareUrl(keepsakeId: string): string {
  const safeId = isValidKeepsakeId(keepsakeId) ? keepsakeId : DEFAULT_KEEPSAKE_ID;
  if (typeof window === 'undefined') return `?letter=${safeId}`;
  return `${window.location.origin}${window.location.pathname}?letter=${encodeURIComponent(safeId)}`;
}

/**
 * Generates a readable, unique URL-safe letter ID like `maya-k9p4`.
 */
export function generateUniqueLetterId(recipientName: string): string {
  const slug = (recipientName || 'friend')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const prefix = slug || 'friend';
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${suffix}`;
}

export interface CloudKeepsakeFields {
  recipientName: string;
  senderName: string;
  birthdayDate: string;
  turningAge: string;
  letterTitle: string;
  letterSalutation: string;
  letterBody: string;
  letterSignOff: string;
  secretWish: string;
  selectedSongId: SongPresetId;
  slideshowIntervalSec: number;
  animationTheme: AnimationTheme;
}

export interface OwnerLetterSummary {
  letterId: string;
  recipientName: string;
  birthdayDate: string;
  letterTitle: string;
  updatedAtMs: number;
}

/**
 * Loads the published birthday greeting for a specific unique ID (no sign-in required).
 */
export async function loadPublicKeepsake(
  keepsakeId: string = DEFAULT_KEEPSAKE_ID
): Promise<{
  exists: boolean;
  data: Partial<CloudKeepsakeFields> | null;
}> {
  const safeId = isValidKeepsakeId(keepsakeId) ? keepsakeId : DEFAULT_KEEPSAKE_ID;
  const docPath = `${KEEPSAKES_COLLECTION}/${safeId}`;
  try {
    const snap = await getDoc(doc(db, KEEPSAKES_COLLECTION, safeId));
    if (!snap.exists()) {
      return { exists: false, data: null };
    }
    const raw = snap.data() as Partial<CloudKeepsakeFields>;
    return {
      exists: true,
      data: {
        recipientName: typeof raw.recipientName === 'string' ? raw.recipientName : undefined,
        senderName: typeof raw.senderName === 'string' ? raw.senderName : undefined,
        birthdayDate: typeof raw.birthdayDate === 'string' ? raw.birthdayDate : undefined,
        turningAge: typeof raw.turningAge === 'string' ? raw.turningAge : undefined,
        letterTitle: typeof raw.letterTitle === 'string' ? raw.letterTitle : undefined,
        letterSalutation: typeof raw.letterSalutation === 'string' ? raw.letterSalutation : undefined,
        letterBody: typeof raw.letterBody === 'string' ? raw.letterBody : undefined,
        letterSignOff: typeof raw.letterSignOff === 'string' ? raw.letterSignOff : undefined,
        secretWish: typeof raw.secretWish === 'string' ? raw.secretWish : undefined,
        selectedSongId:
          raw.selectedSongId && ALLOWED_SONGS.includes(raw.selectedSongId)
            ? raw.selectedSongId
            : undefined,
        slideshowIntervalSec:
          typeof raw.slideshowIntervalSec === 'number'
            ? clampInterval(raw.slideshowIntervalSec)
            : undefined,
        animationTheme:
          raw.animationTheme && ALLOWED_THEMES.includes(raw.animationTheme)
            ? raw.animationTheme
            : undefined,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

/**
 * Saves greeting text and presentation settings for a specific unique letter ID
 * (enforced strictly to verified owner in rules).
 */
export async function saveOwnerKeepsake(
  ownerId: string,
  config: BirthdayConfig,
  existsInCloud: boolean,
  keepsakeId: string = DEFAULT_KEEPSAKE_ID
): Promise<void> {
  const safeId = isValidKeepsakeId(keepsakeId) ? keepsakeId : DEFAULT_KEEPSAKE_ID;
  const docPath = `${KEEPSAKES_COLLECTION}/${safeId}`;
  const mutablePayload = {
    recipientName: clampStr(config.recipientName, 80),
    senderName: clampStr(config.senderName, 80),
    birthdayDate: clampStr(config.birthdayDate, 60),
    turningAge: clampStr(config.turningAge, 20),
    letterTitle: clampStr(config.letterTitle, 140),
    letterSalutation: clampStr(config.letterSalutation, 120),
    letterBody: clampStr(config.letterBody, 10000),
    letterSignOff: clampStr(config.letterSignOff, 120),
    secretWish: clampStr(config.secretWish, 1000),
    selectedSongId: sanitizeSongId(config.selectedSongId),
    slideshowIntervalSec: clampInterval(config.slideshowIntervalSec),
    animationTheme: sanitizeTheme(config.animationTheme),
    updatedAt: serverTimestamp(),
  };

  let actuallyExists = existsInCloud;
  const ref = doc(db, KEEPSAKES_COLLECTION, safeId);
  try {
    const existingSnap = await getDoc(ref);
    actuallyExists = existingSnap.exists();
  } catch {
    // Fall back to caller hint if pre-check fails
  }

  try {
    if (!actuallyExists) {
      await setDoc(ref, {
        ownerId,
        ...mutablePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutablePayload);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      actuallyExists ? OperationType.UPDATE : OperationType.CREATE,
      docPath
    );
  }
}

/**
 * Deletes the greeting document for a specific letter ID (owner only).
 */
export async function deleteOwnerKeepsake(keepsakeId: string): Promise<void> {
  if (!isValidKeepsakeId(keepsakeId)) return;
  const docPath = `${KEEPSAKES_COLLECTION}/${keepsakeId}`;
  try {
    await deleteDoc(doc(db, KEEPSAKES_COLLECTION, keepsakeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

/**
 * Lists every letter created by the verified owner from their private index.
 */
export async function listOwnerLetters(ownerId: string): Promise<OwnerLetterSummary[]> {
  const path = `${OWNER_INDEXES_COLLECTION}/${ownerId}/${OWNER_LETTERS_SUBCOLLECTION}`;
  try {
    const q = query(
      collection(db, OWNER_INDEXES_COLLECTION, ownerId, OWNER_LETTERS_SUBCOLLECTION),
      where('ownerId', '==', ownerId),
      limit(100)
    );
    const snap = await getDocs(q);
    const items: OwnerLetterSummary[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as {
        letterId?: string;
        recipientName?: string;
        birthdayDate?: string;
        letterTitle?: string;
        updatedAt?: { toMillis?: () => number };
      };
      const id = typeof data.letterId === 'string' ? data.letterId : docSnap.id;
      if (!isValidKeepsakeId(id)) return;
      items.push({
        letterId: id,
        recipientName: typeof data.recipientName === 'string' ? data.recipientName : 'Untitled',
        birthdayDate: typeof data.birthdayDate === 'string' ? data.birthdayDate : '',
        letterTitle: typeof data.letterTitle === 'string' ? data.letterTitle : '',
        updatedAtMs:
          data.updatedAt && typeof data.updatedAt.toMillis === 'function'
            ? data.updatedAt.toMillis()
            : 0,
      });
    });
    items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Creates or updates a summary row in the owner's private letter index.
 */
export async function upsertOwnerLetterIndex(
  ownerId: string,
  letterId: string,
  summary: {
    recipientName: string;
    birthdayDate: string;
    letterTitle: string;
  }
): Promise<void> {
  if (!isValidKeepsakeId(ownerId) || !isValidKeepsakeId(letterId)) return;
  const path = `${OWNER_INDEXES_COLLECTION}/${ownerId}/${OWNER_LETTERS_SUBCOLLECTION}/${letterId}`;
  const ref = doc(db, OWNER_INDEXES_COLLECTION, ownerId, OWNER_LETTERS_SUBCOLLECTION, letterId);

  const mutable = {
    recipientName: clampStr(summary.recipientName || 'Untitled', 80),
    birthdayDate: clampStr(summary.birthdayDate || '', 60),
    letterTitle: clampStr(summary.letterTitle || '', 140),
    updatedAt: serverTimestamp(),
  };

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch {
    // Default to create
  }

  try {
    if (!exists) {
      await setDoc(ref, {
        ownerId,
        letterId,
        ...mutable,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutable);
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

/**
 * Removes a letter entry from the owner's private sidebar index.
 */
export async function deleteOwnerLetterIndex(ownerId: string, letterId: string): Promise<void> {
  if (!isValidKeepsakeId(ownerId) || !isValidKeepsakeId(letterId)) return;
  const path = `${OWNER_INDEXES_COLLECTION}/${ownerId}/${OWNER_LETTERS_SUBCOLLECTION}/${letterId}`;
  try {
    await deleteDoc(
      doc(db, OWNER_INDEXES_COLLECTION, ownerId, OWNER_LETTERS_SUBCOLLECTION, letterId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
