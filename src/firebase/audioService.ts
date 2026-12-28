import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { getCachedAudio, setCachedAudio } from '../utils/letterCache';

const KEEPSAKES_COLLECTION = 'keepsakes';
const DEFAULT_KEEPSAKE_ID = 'primary';
const AUDIO_META_COLLECTION = 'audioMeta';
const AUDIO_META_DOC_ID = 'current';
const AUDIO_CHUNKS_COLLECTION = 'audioChunks';

export const MAX_AUDIO_BYTES = 4_800_000; // ~4.8 MB raw audio file
const CHUNK_SIZE_CHARS = 260_000; // Safe margin below 300k rule limit
const MAX_CHUNKS = 28;

export interface CloudAudioMeta {
  ownerId: string;
  uploadId: string;
  fileName: string;
  mimeType: string;
  chunkCount: number;
  totalSize: number;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const blockSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += blockSize) {
    const slice = bytes.subarray(i, i + blockSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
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

export async function uploadCustomAudioToCloud(
  ownerId: string,
  file: File,
  onProgress?: (uploaded: number, total: number) => void,
  keepsakeId: string = DEFAULT_KEEPSAKE_ID
): Promise<{ fileName: string; uploadId: string }> {
  if (file.size <= 0) {
    throw new Error('Selected audio file is empty.');
  }
  if (file.size > MAX_AUDIO_BYTES) {
    throw new Error('Please choose an audio file under 4.8 MB (such as a standard MP3 or M4A).');
  }

  const fileName = (file.name.replace(/\.[^.]+$/, '') || 'Custom Song').slice(0, 160);
  const mimeType = safeMimeType(file.type, file.name);
  const arrayBuffer = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(arrayBuffer);

  const chunks: string[] = [];
  for (let offset = 0; offset < base64.length; offset += CHUNK_SIZE_CHARS) {
    chunks.push(base64.slice(offset, offset + CHUNK_SIZE_CHARS));
  }

  if (chunks.length === 0 || chunks.length > MAX_CHUNKS) {
    throw new Error('Audio file is too large to save online. Please try a shorter or compressed MP3.');
  }

  const metaPath = `${KEEPSAKES_COLLECTION}/${keepsakeId}/${AUDIO_META_COLLECTION}/${AUDIO_META_DOC_ID}`;
  const metaRef = doc(
    db,
    KEEPSAKES_COLLECTION,
    keepsakeId,
    AUDIO_META_COLLECTION,
    AUDIO_META_DOC_ID
  );

  // Check if previous upload exists so we can clean up stale chunks afterward
  let previousMeta: CloudAudioMeta | null = null;
  try {
    const existingSnap = await getDoc(metaRef);
    if (existingSnap.exists()) {
      previousMeta = existingSnap.data() as CloudAudioMeta;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, metaPath);
  }

  const uploadId = `u_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  // 1. Upload every chunk under the new unique uploadId (atomic swap!)
  for (let i = 0; i < chunks.length; i += 1) {
    const chunkId = `${uploadId}_${i}`;
    const chunkPath = `${KEEPSAKES_COLLECTION}/${keepsakeId}/${AUDIO_CHUNKS_COLLECTION}/${chunkId}`;
    try {
      await setDoc(
        doc(db, KEEPSAKES_COLLECTION, keepsakeId, AUDIO_CHUNKS_COLLECTION, chunkId),
        {
          ownerId,
          uploadId,
          index: i,
          data: chunks[i],
          createdAt: serverTimestamp(),
        }
      );
      onProgress?.(i + 1, chunks.length);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, chunkPath);
    }
  }

  // 2. Point audioMeta/current to the complete new uploadId
  try {
    const metaPayload = {
      uploadId,
      fileName,
      mimeType,
      chunkCount: chunks.length,
      totalSize: file.size,
      updatedAt: serverTimestamp(),
    };
    if (!previousMeta) {
      await setDoc(metaRef, {
        ownerId,
        ...metaPayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(metaRef, metaPayload);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      previousMeta ? OperationType.UPDATE : OperationType.CREATE,
      metaPath
    );
  }

  // 3. Best-effort cleanup of previous upload's chunks to stay tidy
  if (previousMeta && previousMeta.uploadId !== uploadId && previousMeta.chunkCount > 0) {
    const prevId = previousMeta.uploadId;
    const prevCount = Math.min(previousMeta.chunkCount, MAX_CHUNKS);
    for (let i = 0; i < prevCount; i += 1) {
      void deleteDoc(
        doc(
          db,
          KEEPSAKES_COLLECTION,
          keepsakeId,
          AUDIO_CHUNKS_COLLECTION,
          `${prevId}_${i}`
        )
      ).catch(() => {});
    }
  }

  // Cache locally so the uploader's device never re-downloads all chunks
  void setCachedAudio(keepsakeId, {
    uploadId,
    fileName,
    mimeType,
    buffer: arrayBuffer.slice(0),
  });

  return { fileName, uploadId };
}

export async function loadCustomAudioFromCloud(
  keepsakeId: string = DEFAULT_KEEPSAKE_ID
): Promise<{
  url: string;
  mimeType: string;
  fileName: string;
  uploadId: string;
  buffer: ArrayBuffer;
} | null> {
  const metaPath = `${KEEPSAKES_COLLECTION}/${keepsakeId}/${AUDIO_META_COLLECTION}/${AUDIO_META_DOC_ID}`;
  let meta: CloudAudioMeta | null = null;
  try {
    const metaSnap = await getDoc(
      doc(db, KEEPSAKES_COLLECTION, keepsakeId, AUDIO_META_COLLECTION, AUDIO_META_DOC_ID)
    );
    if (!metaSnap.exists()) return null;
    meta = metaSnap.data() as CloudAudioMeta;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, metaPath);
  }

  if (!meta || !meta.uploadId || !meta.chunkCount || meta.chunkCount <= 0) {
    return null;
  }

  const mimeType = safeMimeType(meta.mimeType || 'audio/mpeg', meta.fileName || '');
  const resolvedName = meta.fileName || 'Custom Song';

  // Reuse cached audio bytes if uploadId hasn't changed (saves up to 28 reads per visit!)
  const cached = await getCachedAudio(keepsakeId);
  if (cached && cached.uploadId === meta.uploadId && cached.buffer.byteLength > 0) {
    const cachedBlob = new Blob([cached.buffer.slice(0)], { type: cached.mimeType || mimeType });
    const cachedUrl = URL.createObjectURL(cachedBlob);
    return {
      url: cachedUrl,
      mimeType: cached.mimeType || mimeType,
      fileName: resolvedName,
      uploadId: meta.uploadId,
      buffer: cached.buffer.slice(0),
    };
  }

  const count = Math.min(meta.chunkCount, MAX_CHUNKS);
  const chunkPromises = Array.from({ length: count }, (_, idx) => {
    const chunkId = `${meta!.uploadId}_${idx}`;
    return getDoc(
      doc(db, KEEPSAKES_COLLECTION, keepsakeId, AUDIO_CHUNKS_COLLECTION, chunkId)
    );
  });

  const snaps = await Promise.all(chunkPromises);
  let base64 = '';
  for (const snap of snaps) {
    if (!snap.exists()) return null;
    const data = snap.data()?.data;
    if (typeof data !== 'string') return null;
    base64 += data;
  }

  const blob = base64ToBlob(base64, mimeType);
  const buffer = await blob.arrayBuffer();
  void setCachedAudio(keepsakeId, {
    uploadId: meta.uploadId,
    fileName: resolvedName,
    mimeType,
    buffer: buffer.slice(0),
  });
  const url = URL.createObjectURL(blob);
  return {
    url,
    mimeType,
    fileName: resolvedName,
    uploadId: meta.uploadId,
    buffer,
  };
}

export async function checkCloudAudioMeta(
  keepsakeId: string = DEFAULT_KEEPSAKE_ID
): Promise<{ fileName: string; uploadId: string } | null> {
  try {
    const metaSnap = await getDoc(
      doc(db, KEEPSAKES_COLLECTION, keepsakeId, AUDIO_META_COLLECTION, AUDIO_META_DOC_ID)
    );
    if (!metaSnap.exists()) return null;
    const meta = metaSnap.data() as Partial<CloudAudioMeta>;
    if (!meta.uploadId || !meta.chunkCount) return null;
    return {
      fileName: meta.fileName || 'Custom Song',
      uploadId: meta.uploadId,
    };
  } catch {
    return null;
  }
}

export async function deleteCustomAudioFromCloud(keepsakeId: string): Promise<void> {
  try {
    const metaRef = doc(
      db,
      KEEPSAKES_COLLECTION,
      keepsakeId,
      AUDIO_META_COLLECTION,
      AUDIO_META_DOC_ID
    );
    const snap = await getDoc(metaRef);
    if (snap.exists()) {
      const meta = snap.data() as Partial<CloudAudioMeta>;
      if (meta.uploadId && meta.chunkCount && meta.chunkCount > 0) {
        const count = Math.min(meta.chunkCount, MAX_CHUNKS);
        for (let i = 0; i < count; i += 1) {
          void deleteDoc(
            doc(
              db,
              KEEPSAKES_COLLECTION,
              keepsakeId,
              AUDIO_CHUNKS_COLLECTION,
              `${meta.uploadId}_${i}`
            )
          ).catch(() => {});
        }
      }
      await deleteDoc(metaRef).catch(() => {});
    }
  } catch {
    // Best-effort cleanup
  }
}
