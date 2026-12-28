import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { AnimationTheme, BirthdayConfig, SongPresetId } from '../types/birthday';
import { db, handleFirestoreError, OperationType } from './config';

const KEEPSAKES_COLLECTION = 'keepsakes';
const PRIMARY_DOC_ID = 'primary';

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

/**
 * Loads the published birthday greeting (single doc by exact ID, no sign-in required).
 */
export async function loadPublicKeepsake(): Promise<{
  exists: boolean;
  data: Partial<CloudKeepsakeFields> | null;
}> {
  const docPath = `${KEEPSAKES_COLLECTION}/${PRIMARY_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, KEEPSAKES_COLLECTION, PRIMARY_DOC_ID));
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
 * Saves greeting text and presentation settings (enforced strictly to verified owner in rules).
 */
export async function saveOwnerKeepsake(
  ownerId: string,
  config: BirthdayConfig,
  existsInCloud: boolean
): Promise<void> {
  const docPath = `${KEEPSAKES_COLLECTION}/${PRIMARY_DOC_ID}`;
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
  const ref = doc(db, KEEPSAKES_COLLECTION, PRIMARY_DOC_ID);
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
