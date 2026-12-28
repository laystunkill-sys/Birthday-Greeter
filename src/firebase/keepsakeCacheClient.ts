import { DEFAULT_BIRTHDAY_CONFIG } from '../data/defaultData';
import { getCachedPhotos, setCachedPhotos } from '../utils/letterCache';
import { MemorySlide } from '../types/birthday';
import { CloudKeepsakeFields } from './keepsakeService';
import { PhotoMetaItem } from './photoService';

export interface ServerSummaryResponse {
  exists: boolean;
  data: Partial<CloudKeepsakeFields> | null;
  photoMeta: { exists: boolean; items: PhotoMetaItem[] };
  audioMeta: {
    fileName: string;
    mimeType: string;
    uploadId: string;
    chunkCount: number;
  } | null;
}

const BUILTIN_IMAGE_MAP = new Map<string, string>(
  DEFAULT_BIRTHDAY_CONFIG.memories.map((m) => [m.id, m.imageUrl])
);

export function getServerAudioStreamUrl(letterId: string, uploadId: string): string {
  return `/api/keepsake/${encodeURIComponent(letterId)}/audio/${encodeURIComponent(uploadId)}`;
}

/**
 * Fetches the letter, photo manifest, and audio metadata via the caching Express proxy
 * so multiple visitors and refreshes cost ~0 Firestore reads.
 */
export async function fetchCachedSummaryFromServer(
  letterId: string
): Promise<
  | { ok: true; payload: ServerSummaryResponse }
  | { ok: false; isQuota: boolean; status: number }
> {
  try {
    const res = await fetch(`/api/keepsake/${encodeURIComponent(letterId)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { ok: false, isQuota: res.status === 429, status: res.status };
    }
    const payload = (await res.json()) as ServerSummaryResponse;
    if (!payload || typeof payload !== 'object' || !('exists' in payload)) {
      return { ok: false, isQuota: false, status: 500 };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, isQuota: false, status: 0 };
  }
}

/**
 * Resolves slideshow photo bytes using IndexedDB first, then the server immutable cache.
 */
export async function resolvePhotoMemoriesFromServer(
  letterId: string,
  items: PhotoMetaItem[]
): Promise<{ memories: MemorySlide[]; cloudIds: string[] }> {
  const cached = await getCachedPhotos(letterId);
  const cachedById = new Map<string, MemorySlide>();
  if (cached && Array.isArray(cached.memories)) {
    for (const mem of cached.memories) {
      if (mem && typeof mem.id === 'string' && typeof mem.imageUrl === 'string') {
        cachedById.set(mem.id, mem);
      }
    }
  }

  const resolved = await Promise.all(
    items.slice(0, 20).map(async (item): Promise<{ slide: MemorySlide | null; cloudId?: string }> => {
      if (!item || typeof item.id !== 'string') return { slide: null };

      if (item.kind === 'builtin') {
        const bundledUrl = BUILTIN_IMAGE_MAP.get(item.id);
        if (!bundledUrl) return { slide: null };
        return {
          slide: {
            id: item.id,
            imageUrl: bundledUrl,
            title: item.title || '',
            date: item.date || '',
            location: item.location || '',
            caption: item.caption || '',
          },
        };
      }

      const cachedSlide = cachedById.get(item.id);
      if (cachedSlide && cachedSlide.imageUrl.startsWith('data:image/')) {
        return {
          cloudId: item.id,
          slide: {
            id: item.id,
            imageUrl: cachedSlide.imageUrl,
            title: item.title || '',
            date: item.date || '',
            location: item.location || '',
            caption: item.caption || '',
          },
        };
      }

      try {
        const res = await fetch(
          `/api/keepsake/${encodeURIComponent(letterId)}/photo/${encodeURIComponent(item.id)}`,
          { method: 'GET', headers: { Accept: 'application/json' } }
        );
        if (!res.ok) return { slide: null };
        const json = (await res.json()) as { dataUrl?: string };
        if (typeof json.dataUrl !== 'string' || !json.dataUrl.startsWith('data:image/')) {
          return { slide: null };
        }
        return {
          cloudId: item.id,
          slide: {
            id: item.id,
            imageUrl: json.dataUrl,
            title: item.title || '',
            date: item.date || '',
            location: item.location || '',
            caption: item.caption || '',
          },
        };
      } catch {
        return { slide: null };
      }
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

  if (memories.length > 0) {
    const signature = items.map((item) => `${item.kind}:${item.id}`).join('|');
    void setCachedPhotos(letterId, signature, memories, cloudIds);
  }

  return { memories, cloudIds };
}

/**
 * Quietly tells the server cache to refresh this letter after the owner saves changes.
 */
export function invalidateServerKeepsakeCache(letterId: string): void {
  void fetch(`/api/keepsake/${encodeURIComponent(letterId)}/invalidate`, {
    method: 'POST',
  }).catch(() => {});
}
