import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { initializeApp } from 'firebase/app';
import { doc, getDoc, getFirestore } from 'firebase/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const MAX_CHUNKS = 28;
const SUMMARY_TTL_MS = 5 * 60 * 1000; // 5 minutes fresh; stale served if Firestore hits quota
const INVALIDATE_COOLDOWN_MS = 3_000;
const MAX_CACHED_SONGS = 8;
const MAX_CACHED_PHOTOS = 120;

interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
const firebaseApp = initializeApp(firebaseConfig);
const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId)
  : getFirestore(firebaseApp);

interface PublicPhotoMetaItem {
  id: string;
  kind: 'builtin' | 'cloud';
  title: string;
  date: string;
  location: string;
  caption: string;
}

interface SummaryPayload {
  exists: boolean;
  data: Record<string, unknown> | null;
  photoMeta: { exists: boolean; items: PublicPhotoMetaItem[] };
  audioMeta: { fileName: string; mimeType: string; uploadId: string; chunkCount: number } | null;
}

interface CachedSummary {
  payload: SummaryPayload;
  fetchedAtMs: number;
}

interface CachedPhoto {
  mimeType: string;
  dataUrl: string;
}

interface CachedAudio {
  mimeType: string;
  fileName: string;
  buffer: Buffer;
}

const summaryCache = new Map<string, CachedSummary>();
const summaryInFlight = new Map<string, Promise<SummaryPayload>>();
const lastInvalidateMs = new Map<string, number>();

const photoCache = new Map<string, CachedPhoto>();
const photoInFlight = new Map<string, Promise<CachedPhoto | null>>();

const audioCache = new Map<string, CachedAudio>();
const audioInFlight = new Map<string, Promise<CachedAudio | null>>();

function isValidId(value: unknown): value is string {
  return typeof value === 'string' && VALID_ID_REGEX.test(value);
}

function setBoundedMap<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (map.has(key)) {
    map.delete(key);
  }
  map.set(key, value);
  while (map.size > maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

function sanitizeKeepsakeData(raw: Record<string, unknown>): Record<string, unknown> {
  return {
    recipientName: typeof raw.recipientName === 'string' ? raw.recipientName : undefined,
    senderName: typeof raw.senderName === 'string' ? raw.senderName : undefined,
    birthdayDate: typeof raw.birthdayDate === 'string' ? raw.birthdayDate : undefined,
    turningAge: typeof raw.turningAge === 'string' ? raw.turningAge : undefined,
    letterTitle: typeof raw.letterTitle === 'string' ? raw.letterTitle : undefined,
    letterSalutation: typeof raw.letterSalutation === 'string' ? raw.letterSalutation : undefined,
    letterBody: typeof raw.letterBody === 'string' ? raw.letterBody : undefined,
    letterSignOff: typeof raw.letterSignOff === 'string' ? raw.letterSignOff : undefined,
    secretWish: typeof raw.secretWish === 'string' ? raw.secretWish : undefined,
    selectedSongId: typeof raw.selectedSongId === 'string' ? raw.selectedSongId : undefined,
    slideshowIntervalSec:
      typeof raw.slideshowIntervalSec === 'number' ? raw.slideshowIntervalSec : undefined,
    animationTheme: typeof raw.animationTheme === 'string' ? raw.animationTheme : undefined,
  };
}

function sanitizePhotoItems(rawItems: unknown): PublicPhotoMetaItem[] {
  if (!Array.isArray(rawItems)) return [];
  const items: PublicPhotoMetaItem[] = [];
  for (const raw of rawItems.slice(0, 20)) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    if (!isValidId(item.id)) continue;
    if (item.kind !== 'builtin' && item.kind !== 'cloud') continue;
    items.push({
      id: item.id,
      kind: item.kind,
      title: typeof item.title === 'string' ? item.title : '',
      date: typeof item.date === 'string' ? item.date : '',
      location: typeof item.location === 'string' ? item.location : '',
      caption: typeof item.caption === 'string' ? item.caption : '',
    });
  }
  return items;
}

function safeMimeType(rawType: string, fileName: string): string {
  const normalized = (rawType || '').toLowerCase().trim();
  if (normalized === 'audio/mp3' || normalized === 'audio/x-mp3' || normalized === 'audio/mpeg3') {
    return 'audio/mpeg';
  }
  if (
    normalized === 'audio/x-m4a' ||
    normalized === 'audio/m4a' ||
    normalized === 'audio/x-mp4' ||
    normalized === 'video/mp4'
  ) {
    return 'audio/mp4';
  }
  if (normalized === 'audio/x-wav' || normalized === 'audio/wave') {
    return 'audio/wav';
  }
  if (normalized.startsWith('audio/')) {
    return normalized.slice(0, 80);
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) return 'audio/mp4';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.webm')) return 'audio/webm';
  return 'audio/mpeg';
}

async function fetchSummaryFromFirestore(letterId: string): Promise<SummaryPayload> {
  const [letterSnap, photoMetaSnap, audioMetaSnap] = await Promise.all([
    getDoc(doc(db, 'keepsakes', letterId)),
    getDoc(doc(db, 'keepsakes', letterId, 'photoMeta', 'current')),
    getDoc(doc(db, 'keepsakes', letterId, 'audioMeta', 'current')),
  ]);

  const exists = letterSnap.exists();
  const data = exists ? sanitizeKeepsakeData(letterSnap.data() as Record<string, unknown>) : null;

  const photoMeta = photoMetaSnap.exists()
    ? {
        exists: true,
        items: sanitizePhotoItems((photoMetaSnap.data() as Record<string, unknown>).items),
      }
    : { exists: false, items: [] };

  let audioMeta: SummaryPayload['audioMeta'] = null;
  if (audioMetaSnap.exists()) {
    const raw = audioMetaSnap.data() as Record<string, unknown>;
    const uploadId = typeof raw.uploadId === 'string' ? raw.uploadId : '';
    const chunkCount = typeof raw.chunkCount === 'number' ? raw.chunkCount : 0;
    if (isValidId(uploadId) && chunkCount > 0 && chunkCount <= MAX_CHUNKS) {
      const fileName = typeof raw.fileName === 'string' ? raw.fileName : 'Custom Song';
      audioMeta = {
        fileName,
        mimeType: safeMimeType(typeof raw.mimeType === 'string' ? raw.mimeType : '', fileName),
        uploadId,
        chunkCount,
      };
    }
  }

  return { exists, data, photoMeta, audioMeta };
}

async function getCachedSummaryOrFetch(letterId: string): Promise<SummaryPayload> {
  const cached = summaryCache.get(letterId);
  if (cached && Date.now() - cached.fetchedAtMs < SUMMARY_TTL_MS) {
    return cached.payload;
  }

  const inFlight = summaryInFlight.get(letterId);
  if (inFlight) {
    return inFlight;
  }

  const promise = fetchSummaryFromFirestore(letterId)
    .then((payload) => {
      summaryCache.set(letterId, { payload, fetchedAtMs: Date.now() });
      return payload;
    })
    .catch((err) => {
      // If Firestore temporarily hits quota, serve last known good letter instead of failing!
      if (cached) {
        return cached.payload;
      }
      throw err;
    })
    .finally(() => {
      summaryInFlight.delete(letterId);
    });

  summaryInFlight.set(letterId, promise);
  return promise;
}

async function getCachedPhotoOrFetch(
  letterId: string,
  photoId: string
): Promise<CachedPhoto | null> {
  const cacheKey = `${letterId}:${photoId}`;
  const cached = photoCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const inFlight = photoInFlight.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const promise = getDoc(doc(db, 'keepsakes', letterId, 'photos', photoId))
    .then((snap) => {
      if (!snap.exists()) return null;
      const raw = snap.data() as Record<string, unknown>;
      const dataUrl = typeof raw.dataUrl === 'string' ? raw.dataUrl : '';
      if (!dataUrl.startsWith('data:image/')) return null;
      const mimeType = typeof raw.mimeType === 'string' ? raw.mimeType : 'image/jpeg';
      const entry: CachedPhoto = { mimeType, dataUrl };
      setBoundedMap(photoCache, cacheKey, entry, MAX_CACHED_PHOTOS);
      return entry;
    })
    .finally(() => {
      photoInFlight.delete(cacheKey);
    });

  photoInFlight.set(cacheKey, promise);
  return promise;
}

async function getCachedAudioOrFetch(
  letterId: string,
  uploadId: string
): Promise<CachedAudio | null> {
  const cacheKey = `${letterId}:${uploadId}`;
  const cached = audioCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const inFlight = audioInFlight.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<CachedAudio | null> => {
    const summary = await getCachedSummaryOrFetch(letterId);
    const meta = summary.audioMeta;
    if (!meta || meta.uploadId !== uploadId) {
      // Fallback: check live audioMeta once in case owner just uploaded a song
      const liveMetaSnap = await getDoc(doc(db, 'keepsakes', letterId, 'audioMeta', 'current'));
      if (!liveMetaSnap.exists()) return null;
      const raw = liveMetaSnap.data() as Record<string, unknown>;
      const liveUploadId = typeof raw.uploadId === 'string' ? raw.uploadId : '';
      const liveChunkCount = typeof raw.chunkCount === 'number' ? raw.chunkCount : 0;
      if (liveUploadId !== uploadId || liveChunkCount <= 0 || liveChunkCount > MAX_CHUNKS) {
        return null;
      }
      const fileName = typeof raw.fileName === 'string' ? raw.fileName : 'Custom Song';
      const mimeType = safeMimeType(typeof raw.mimeType === 'string' ? raw.mimeType : '', fileName);
      const chunkSnaps = await Promise.all(
        Array.from({ length: liveChunkCount }, (_, idx) =>
          getDoc(doc(db, 'keepsakes', letterId, 'audioChunks', `${uploadId}_${idx}`))
        )
      );
      let base64 = '';
      for (const snap of chunkSnaps) {
        if (!snap.exists()) return null;
        const part = (snap.data() as Record<string, unknown>).data;
        if (typeof part !== 'string') return null;
        base64 += part;
      }
      const entry: CachedAudio = { mimeType, fileName, buffer: Buffer.from(base64, 'base64') };
      setBoundedMap(audioCache, cacheKey, entry, MAX_CACHED_SONGS);
      return entry;
    }

    const chunkSnaps = await Promise.all(
      Array.from({ length: meta.chunkCount }, (_, idx) =>
        getDoc(doc(db, 'keepsakes', letterId, 'audioChunks', `${uploadId}_${idx}`))
      )
    );
    let base64 = '';
    for (const snap of chunkSnaps) {
      if (!snap.exists()) return null;
      const part = (snap.data() as Record<string, unknown>).data;
      if (typeof part !== 'string') return null;
      base64 += part;
    }
    const entry: CachedAudio = {
      mimeType: meta.mimeType,
      fileName: meta.fileName,
      buffer: Buffer.from(base64, 'base64'),
    };
    setBoundedMap(audioCache, cacheKey, entry, MAX_CACHED_SONGS);
    return entry;
  })().finally(() => {
    audioInFlight.delete(cacheKey);
  });

  audioInFlight.set(cacheKey, promise);
  return promise;
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/keepsake/:id', async (req: Request, res: Response) => {
    const letterId = req.params.id;
    if (!isValidId(letterId)) {
      res.status(400).json({ error: 'Invalid letter ID.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const payload = await getCachedSummaryOrFetch(letterId);
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=300');
      res.status(200).json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      const isQuota =
        message.toLowerCase().includes('quota') ||
        message.toLowerCase().includes('resource-exhausted');
      res.status(isQuota ? 429 : 503).json({
        error: isQuota
          ? 'Daily cloud limit reached temporarily.'
          : 'Could not load letter right now.',
      });
    }
  });

  app.get('/api/keepsake/:id/photo/:photoId', async (req: Request, res: Response) => {
    const letterId = req.params.id;
    const photoId = req.params.photoId;
    if (!isValidId(letterId) || !isValidId(photoId)) {
      res.status(400).json({ error: 'Invalid photo ID.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const photo = await getCachedPhotoOrFetch(letterId, photoId);
      if (!photo) {
        res.status(404).json({ error: 'Photo not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.status(200).json(photo);
    } catch {
      res.status(503).json({ error: 'Could not load photo right now.' });
    }
  });

  app.get('/api/keepsake/:id/audio/:uploadId', async (req: Request, res: Response) => {
    const letterId = req.params.id;
    const uploadId = req.params.uploadId;
    if (!isValidId(letterId) || !isValidId(uploadId)) {
      res.status(400).json({ error: 'Invalid audio ID.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const audio = await getCachedAudioOrFetch(letterId, uploadId);
      if (!audio) {
        res.status(404).json({ error: 'Audio not found.' });
        return;
      }

      const total = audio.buffer.length;
      res.setHeader('Content-Type', audio.mimeType);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

      const rangeHeader = req.headers.range;
      if (rangeHeader) {
        const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
        if (match) {
          const start = match[1] ? Number.parseInt(match[1], 10) : 0;
          const end = match[2] ? Number.parseInt(match[2], 10) : total - 1;
          if (start >= 0 && end >= start && end < total) {
            res.status(206);
            res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
            res.setHeader('Content-Length', String(end - start + 1));
            res.end(audio.buffer.subarray(start, end + 1));
            return;
          }
        }
      }

      res.setHeader('Content-Length', String(total));
      res.status(200).end(audio.buffer);
    } catch {
      res.status(503).json({ error: 'Could not load audio right now.' });
    }
  });

  app.post('/api/keepsake/:id/invalidate', (req: Request, res: Response) => {
    const letterId = req.params.id;
    if (!isValidId(letterId)) {
      res.status(400).json({ error: 'Invalid letter ID.' });
      return;
    }
    const now = Date.now();
    const prev = lastInvalidateMs.get(letterId) ?? 0;
    if (now - prev >= INVALIDATE_COOLDOWN_MS) {
      lastInvalidateMs.set(letterId, now);
      summaryCache.delete(letterId);
    }
    res.status(200).json({ ok: true });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Keepsake server listening on http://localhost:${port}`);
  });
}

void createServer();
