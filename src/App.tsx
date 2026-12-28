import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { Lock, LogOut, PanelLeft, PencilLine } from 'lucide-react';
import {
  clearSavedConfig,
  compressImageFile,
  DEFAULT_BIRTHDAY_CONFIG,
  loadSavedConfig,
  saveConfig,
} from './data/defaultData';
import { BirthdayConfig, MemorySlide, SongPresetId } from './types/birthday';
import { soundtrackEngine } from './audio/soundtrackEngine';
import {
  CelebrationBurstRequest,
  CelebrationCanvas,
} from './components/CelebrationCanvas';
import { BackdropSlideshow } from './components/BackdropSlideshow';
import { EnvelopeIntro } from './components/EnvelopeIntro';
import { FloatingLetterCard } from './components/FloatingLetterCard';
import { SimpleControlsBar } from './components/SimpleControlsBar';
import {
  SimpleEditorDrawer,
  SimpleEditorTab,
} from './components/SimpleEditorDrawer';
import { LettersSidebar } from './components/LettersSidebar';
import { CakeBlowModal } from './components/CakeBlowModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OwnerSignInModal } from './components/OwnerSignInModal';
import { auth, OWNER_EMAIL } from './firebase/config';
import {
  buildLetterShareUrl,
  DEFAULT_KEEPSAKE_ID,
  deleteOwnerKeepsake,
  deleteOwnerLetterIndex,
  generateUniqueLetterId,
  getInitialKeepsakeIdFromUrl,
  listOwnerLetters,
  loadPublicKeepsake,
  OwnerLetterSummary,
  saveOwnerKeepsake,
  upsertOwnerLetterIndex,
} from './firebase/keepsakeService';
import {
  checkCloudAudioMeta,
  deleteCustomAudioFromCloud,
  loadCustomAudioFromCloud,
  uploadCustomAudioToCloud,
} from './firebase/audioService';
import {
  deleteAllPhotosFromCloud,
  loadCloudPhotos,
  MAX_CLOUD_PHOTOS,
  savePhotoManifestToCloud,
  syncLocalDataPhotosToCloud,
  uploadPhotoToCloud,
} from './firebase/photoService';
import {
  deleteCachedLetterAssets,
  getCachedAudio,
  getCachedLetter,
  getCachedPhotos,
  setCachedLetter,
} from './utils/letterCache';
import {
  fetchCachedSummaryFromServer,
  getServerAudioStreamUrl,
  invalidateServerKeepsakeCache,
  resolvePhotoMemoriesFromServer,
} from './firebase/keepsakeCacheClient';

function isQuotaError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return msg.includes('quota') || msg.includes('resource-exhausted');
}

function formatFriendlyError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  if (isQuotaError(err)) {
    return 'Daily cloud limit reached — nothing was deleted. Please try again after it resets.';
  }
  try {
    const parsed = JSON.parse(err.message) as { error?: string };
    if (parsed && typeof parsed.error === 'string' && parsed.error.length > 0) {
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return err.message || fallback;
}

function replaceLetterQueryParam(letterId: string): void {
  if (typeof window === 'undefined') return;
  const nextUrl = `${window.location.pathname}?letter=${encodeURIComponent(letterId)}`;
  window.history.replaceState(null, '', nextUrl);
}

const KeepsakeApp: React.FC = () => {
  const [activeLetterId, setActiveLetterId] = useState<string>(() =>
    getInitialKeepsakeIdFromUrl()
  );
  const [config, setConfig] = useState<BirthdayConfig>(() => {
    const initialId = getInitialKeepsakeIdFromUrl();
    return initialId === DEFAULT_KEEPSAKE_ID
      ? loadSavedConfig()
      : { ...DEFAULT_BIRTHDAY_CONFIG, memories: [] };
  });
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [cloudLoadError, setCloudLoadError] = useState<string | null>(null);
  const [hasDisplayableLetter, setHasDisplayableLetter] = useState(true);
  const [existsInCloud, setExistsInCloud] = useState(false);
  const [photoMetaExistsInCloud, setPhotoMetaExistsInCloud] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [songUploadStatus, setSongUploadStatus] = useState<string | null>(null);
  const [photoUploadStatus, setPhotoUploadStatus] = useState<string | null>(null);
  const [photoSyncError, setPhotoSyncError] = useState<string | null>(null);
  const [cloudPhotoCount, setCloudPhotoCount] = useState(0);
  const [cloudSongName, setCloudSongName] = useState<string | null>(null);
  const dirtyRef = useRef(false);
  const photoDirtyRef = useRef(false);
  const cloudPhotoIdsRef = useRef<string[]>([]);
  const autoPhotoSyncAttemptedRef = useRef(false);
  const initialPlayDoneRef = useRef(false);
  const activeLetterIdRef = useRef(activeLetterId);
  const loadRequestRef = useRef(0);

  // Auth state (receiver never needs to sign in!)
  const [user, setUser] = useState<User | null>(null);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const isOwner = Boolean(user && user.emailVerified && user.email === OWNER_EMAIL);

  // Owner multi-letter sidebar state
  const [ownerLetters, setOwnerLetters] = useState<OwnerLetterSummary[]>([]);
  const [lettersLoading, setLettersLoading] = useState(false);
  const [creatingLetter, setCreatingLetter] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isSlideshowPlaying, setIsSlideshowPlaying] = useState(true);

  // Envelope arrival sequence state (increments key to replay cleanly)
  const [envelopeKey, setEnvelopeKey] = useState(1);
  const [envelopeFinished, setEnvelopeFinished] = useState(false);
  const [isLetterHidden, setIsLetterHidden] = useState(false);

  // Editor & preview state
  const [isPreviewingAsFriend, setIsPreviewingAsFriend] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<SimpleEditorTab>('letter');
  const [cakeOpen, setCakeOpen] = useState(false);

  const [burstRequest, setBurstRequest] = useState<CelebrationBurstRequest | null>(null);
  const [audioState, setAudioState] = useState(() => soundtrackEngine.getState());

  useEffect(() => {
    activeLetterIdRef.current = activeLetterId;
  }, [activeLetterId]);

  // Subscribe to Firebase Auth changes (never blocks the receiver)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!(currentUser && currentUser.emailVerified && currentUser.email === OWNER_EMAIL)) {
        setEditorOpen(false);
        setSidebarOpen(false);
        setOwnerLetters([]);
      }
    });
    return unsubscribe;
  }, []);

  // Load any specific letter (text, photos, custom audio) cleanly with IndexedDB cache & zero duplicate reads
  const loadLetterById = useCallback(async (letterId: string, clearPreviousAudio: boolean) => {
    loadRequestRef.current += 1;
    const reqId = loadRequestRef.current;

    dirtyRef.current = false;
    photoDirtyRef.current = false;
    autoPhotoSyncAttemptedRef.current = false;
    cloudPhotoIdsRef.current = [];

    setCloudLoaded(false);
    setCloudLoadError(null);
    setExistsInCloud(false);
    setPhotoMetaExistsInCloud(false);
    setCloudPhotoCount(0);
    setCloudSongName(null);
    setPhotoSyncError(null);
    setSaveError(null);
    setPhotoUploadStatus(null);
    setSongUploadStatus(null);
    setSaveStatus('idle');
    setActiveSlideIndex(0);

    if (clearPreviousAudio) {
      soundtrackEngine.clearCustomAudio();
    }

    // Read local IndexedDB cache immediately so repeat visits & quota hiccups never show sample "Maya"
    const [cachedLetter, cachedPhotos, cachedAudio] = await Promise.all([
      getCachedLetter(letterId),
      getCachedPhotos(letterId),
      getCachedAudio(letterId),
    ]);
    if (reqId !== loadRequestRef.current) return;

    const cachedMemories =
      cachedPhotos && cachedPhotos.memories.length > 0 ? cachedPhotos.memories : null;

    if (cachedLetter?.exists && cachedLetter.data) {
      setConfig((prev) => ({
        ...(letterId === DEFAULT_KEEPSAKE_ID ? prev : DEFAULT_BIRTHDAY_CONFIG),
        ...cachedLetter.data,
        ...(cachedAudio ? { customSongName: cachedAudio.fileName } : {}),
        memories: cachedMemories ?? (letterId === DEFAULT_KEEPSAKE_ID ? prev.memories : DEFAULT_BIRTHDAY_CONFIG.memories),
      }));
      setHasDisplayableLetter(true);
    }

    try {
      // 1. Try the server read-through cache first (0 Firestore reads on cache hits!)
      const serverRes = await fetchCachedSummaryFromServer(letterId);
      if (reqId !== loadRequestRef.current) return;

      if (serverRes.ok) {
        const { payload } = serverRes;
        setExistsInCloud(payload.exists);
        setCloudLoadError(null);
        setHasDisplayableLetter(true);
        void setCachedLetter(letterId, payload.exists, payload.data);

        let resolvedMemories: MemorySlide[] | null = cachedMemories;
        if (payload.photoMeta.exists) {
          setPhotoMetaExistsInCloud(true);
          const photoRes = await resolvePhotoMemoriesFromServer(letterId, payload.photoMeta.items);
          if (reqId !== loadRequestRef.current) return;
          cloudPhotoIdsRef.current = photoRes.cloudIds;
          setCloudPhotoCount(photoRes.cloudIds.length);
          if (photoRes.memories.length > 0) {
            resolvedMemories = photoRes.memories;
          }
        } else if (cachedPhotos && cachedPhotos.cloudIds.length > 0) {
          cloudPhotoIdsRef.current = cachedPhotos.cloudIds;
          setCloudPhotoCount(cachedPhotos.cloudIds.length);
        }

        const baseFallback: BirthdayConfig =
          letterId === DEFAULT_KEEPSAKE_ID
            ? loadSavedConfig()
            : { ...DEFAULT_BIRTHDAY_CONFIG };

        const cloudData = payload.data;
        const audioMeta = payload.audioMeta;
        const wantsCustomAudio =
          cloudData?.selectedSongId === 'custom' ||
          (!cloudData && Boolean(audioMeta));

        if (wantsCustomAudio && audioMeta) {
          soundtrackEngine.setTrack('custom');
          setCloudSongName(audioMeta.fileName);
          setConfig((prev) => ({
            ...(letterId === DEFAULT_KEEPSAKE_ID ? prev : baseFallback),
            ...(cloudData || {}),
            selectedSongId: 'custom',
            customSongName: audioMeta.fileName,
            memories:
              resolvedMemories ??
              (letterId === DEFAULT_KEEPSAKE_ID ? prev.memories : baseFallback.memories),
          }));
          if (resolvedMemories) setActiveSlideIndex(0);
          setCloudLoaded(true);

          const streamUrl = getServerAudioStreamUrl(letterId, audioMeta.uploadId);
          const matchingBuffer =
            cachedAudio && cachedAudio.uploadId === audioMeta.uploadId
              ? cachedAudio.buffer.slice(0)
              : undefined;
          soundtrackEngine.setCustomAudioUrl(streamUrl, true, matchingBuffer);
          return;
        }

        const nextSongId: SongPresetId =
          cloudData?.selectedSongId ?? baseFallback.selectedSongId ?? 'happy-birthday-piano';
        if (cloudData || resolvedMemories) {
          setConfig({
            ...baseFallback,
            ...(cloudData || {}),
            selectedSongId: nextSongId === 'custom' ? 'happy-birthday-piano' : nextSongId,
            customSongName: '',
            memories: resolvedMemories ?? baseFallback.memories,
          });
          if (resolvedMemories) setActiveSlideIndex(0);
        } else {
          setConfig({ ...baseFallback, customSongName: '' });
        }
        soundtrackEngine.setTrack(nextSongId === 'custom' ? 'happy-birthday-piano' : nextSongId);
        if (initialPlayDoneRef.current) {
          soundtrackEngine.play();
        }
        setCloudLoaded(true);
        return;
      }

      if (serverRes.isQuota) {
        throw new Error('Quota limit exceeded (resource-exhausted).');
      }

      // 2. Fallback to direct Firestore if server cache route isn't available
      const [result, photoResult] = await Promise.all([
        loadPublicKeepsake(letterId),
        loadCloudPhotos(letterId).catch((err: unknown) => {
          console.error('Could not load cloud photos:', err);
          return { exists: false, memories: null, cloudIds: [] };
        }),
      ]);

      if (reqId !== loadRequestRef.current) return;

      setExistsInCloud(result.exists);
      setCloudLoadError(null);
      setHasDisplayableLetter(true);
      const cloudData = result.data;

      // Save real letter snapshot locally for offline / quota resilience
      void setCachedLetter(letterId, result.exists, cloudData);

      if (photoResult.exists) {
        setPhotoMetaExistsInCloud(true);
        cloudPhotoIdsRef.current = photoResult.cloudIds;
        setCloudPhotoCount(photoResult.cloudIds.length);
      } else if (cachedPhotos && cachedPhotos.cloudIds.length > 0) {
        cloudPhotoIdsRef.current = cachedPhotos.cloudIds;
        setCloudPhotoCount(cachedPhotos.cloudIds.length);
      }

      const cloudMemories =
        photoResult.exists && photoResult.memories && photoResult.memories.length > 0
          ? photoResult.memories
          : cachedMemories;

      const baseFallback: BirthdayConfig =
        letterId === DEFAULT_KEEPSAKE_ID
          ? loadSavedConfig()
          : { ...DEFAULT_BIRTHDAY_CONFIG };

      const wantsCustomAudio =
        cloudData?.selectedSongId === 'custom' ||
        (!cloudData && Boolean(cachedAudio));

      if (wantsCustomAudio) {
        soundtrackEngine.setTrack('custom');
        setConfig((prev) => ({
          ...(letterId === DEFAULT_KEEPSAKE_ID ? prev : baseFallback),
          ...(cloudData || {}),
          selectedSongId: 'custom',
          customSongName: cachedAudio?.fileName || '',
          memories:
            cloudMemories ?? (letterId === DEFAULT_KEEPSAKE_ID ? prev.memories : baseFallback.memories),
        }));
        if (cloudMemories) {
          setActiveSlideIndex(0);
        }
        setCloudLoaded(true);

        // Single audioMeta read (and reuses IndexedDB MP3 bytes when uploadId matches!)
        try {
          const cloudAudio = await loadCustomAudioFromCloud(letterId);
          if (reqId !== loadRequestRef.current) return;
          if (cloudAudio) {
            setCloudSongName(cloudAudio.fileName);
            setConfig((prev) => ({
              ...prev,
              selectedSongId: 'custom',
              customSongName: cloudAudio.fileName,
            }));
            soundtrackEngine.setCustomAudioUrl(
              cloudAudio.url,
              true,
              cloudAudio.buffer
            );
          } else if (cachedAudio && cachedAudio.buffer.byteLength > 0) {
            const cachedBlob = new Blob([cachedAudio.buffer.slice(0)], {
              type: cachedAudio.mimeType || 'audio/mpeg',
            });
            setCloudSongName(cachedAudio.fileName);
            soundtrackEngine.setCustomAudioUrl(
              URL.createObjectURL(cachedBlob),
              true,
              cachedAudio.buffer.slice(0)
            );
          } else {
            setCloudSongName(null);
            setConfig((prev) => ({
              ...prev,
              selectedSongId: 'happy-birthday-piano',
              customSongName: '',
            }));
            soundtrackEngine.setTrack('happy-birthday-piano');
            soundtrackEngine.play();
          }
        } catch (err) {
          console.error('Could not load uploaded audio:', err);
          if (reqId !== loadRequestRef.current) return;
          if (cachedAudio && cachedAudio.buffer.byteLength > 0) {
            const cachedBlob = new Blob([cachedAudio.buffer.slice(0)], {
              type: cachedAudio.mimeType || 'audio/mpeg',
            });
            setCloudSongName(cachedAudio.fileName);
            soundtrackEngine.setCustomAudioUrl(
              URL.createObjectURL(cachedBlob),
              true,
              cachedAudio.buffer.slice(0)
            );
          } else {
            soundtrackEngine.setTrack('happy-birthday-piano');
            soundtrackEngine.play();
          }
        }
        return;
      }

      const nextSongId: SongPresetId =
        cloudData?.selectedSongId ?? baseFallback.selectedSongId ?? 'happy-birthday-piano';

      if (cloudData || cloudMemories) {
        setConfig({
          ...baseFallback,
          ...(cloudData || {}),
          customSongName: '',
          memories: cloudMemories ?? baseFallback.memories,
        });
        if (cloudMemories) {
          setActiveSlideIndex(0);
        }
      } else {
        // Brand-new link that does not exist in cloud yet — check legacy audio only once
        const legacyAudioMeta = await checkCloudAudioMeta(letterId);
        if (reqId !== loadRequestRef.current) return;
        if (legacyAudioMeta) {
          setCloudSongName(legacyAudioMeta.fileName);
        }
        setConfig({
          ...baseFallback,
          customSongName: legacyAudioMeta?.fileName || '',
        });
      }

      soundtrackEngine.setTrack(nextSongId);
      if (initialPlayDoneRef.current) {
        soundtrackEngine.play();
      }
      setCloudLoaded(true);
    } catch (err: unknown) {
      console.error('Could not load keepsake from cloud:', err);
      if (reqId !== loadRequestRef.current) return;

      const friendly = formatFriendlyError(
        err,
        'Could not load this letter right now. Nothing was deleted — please try again shortly.'
      );
      setCloudLoadError(friendly);

      // Prefer real cached letter or non-sample local draft instead of EVER showing sample "Maya"!
      if (cachedLetter?.exists && cachedLetter.data) {
        setExistsInCloud(true);
        setHasDisplayableLetter(true);
        setConfig((prev) => ({
          ...(letterId === DEFAULT_KEEPSAKE_ID ? prev : DEFAULT_BIRTHDAY_CONFIG),
          ...cachedLetter.data,
          ...(cachedAudio ? { customSongName: cachedAudio.fileName } : {}),
          memories: cachedMemories ?? prev.memories,
        }));
        if (cachedAudio && cachedAudio.buffer.byteLength > 0) {
          const cachedBlob = new Blob([cachedAudio.buffer.slice(0)], {
            type: cachedAudio.mimeType || 'audio/mpeg',
          });
          setCloudSongName(cachedAudio.fileName);
          soundtrackEngine.setCustomAudioUrl(
            URL.createObjectURL(cachedBlob),
            true,
            cachedAudio.buffer.slice(0)
          );
        }
      } else if (letterId === DEFAULT_KEEPSAKE_ID) {
        const localSaved = loadSavedConfig();
        const isNotSample =
          localSaved.recipientName !== DEFAULT_BIRTHDAY_CONFIG.recipientName ||
          localSaved.letterBody !== DEFAULT_BIRTHDAY_CONFIG.letterBody;
        if (isNotSample) {
          setHasDisplayableLetter(true);
          setConfig(localSaved);
        } else {
          setHasDisplayableLetter(false);
        }
      } else {
        setHasDisplayableLetter(false);
      }

      setCloudLoaded(true);
    }
  }, []);

  // Load the requested letter once on mount (preserving ?letter=<id> and cleaning legacy #wish=)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#wish=')) {
      replaceLetterQueryParam(activeLetterIdRef.current);
    }
    void loadLetterById(activeLetterIdRef.current, false);
  }, [loadLetterById]);

  // Load the owner's private sidebar list once when signed in (no re-fetch on keystrokes)
  const ownerIndexLoadedForUidRef = useRef<string | null>(null);
  const autoIndexedIdsRef = useRef<Set<string>>(new Set());
  const configSummaryRef = useRef({
    recipientName: config.recipientName,
    birthdayDate: config.birthdayDate,
    letterTitle: config.letterTitle,
  });

  useEffect(() => {
    configSummaryRef.current = {
      recipientName: config.recipientName,
      birthdayDate: config.birthdayDate,
      letterTitle: config.letterTitle,
    };
  }, [config.birthdayDate, config.letterTitle, config.recipientName]);

  useEffect(() => {
    if (!isOwner || !user) {
      ownerIndexLoadedForUidRef.current = null;
      autoIndexedIdsRef.current.clear();
      return;
    }
    if (ownerIndexLoadedForUidRef.current === user.uid) return;

    let active = true;
    setLettersLoading(true);
    listOwnerLetters(user.uid)
      .then((items) => {
        if (!active) return;
        ownerIndexLoadedForUidRef.current = user.uid;
        setOwnerLetters(items);
      })
      .catch((err: unknown) => {
        console.error('Could not load owner letters:', err);
      })
      .finally(() => {
        if (active) setLettersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOwner, user]);

  // First-time upgrade safety: ensure the currently open existing cloud letter appears in sidebar
  useEffect(() => {
    if (
      !isOwner ||
      !user ||
      !cloudLoaded ||
      !existsInCloud ||
      lettersLoading ||
      ownerIndexLoadedForUidRef.current !== user.uid ||
      autoIndexedIdsRef.current.has(activeLetterId)
    ) {
      return;
    }

    const alreadyIndexed = ownerLetters.some((item) => item.letterId === activeLetterId);
    if (alreadyIndexed) {
      autoIndexedIdsRef.current.add(activeLetterId);
      return;
    }

    autoIndexedIdsRef.current.add(activeLetterId);
    const { recipientName, birthdayDate, letterTitle } = configSummaryRef.current;
    const summary: OwnerLetterSummary = {
      letterId: activeLetterId,
      recipientName: recipientName || 'Untitled',
      birthdayDate: birthdayDate || '',
      letterTitle: letterTitle || '',
      updatedAtMs: Date.now(),
    };

    upsertOwnerLetterIndex(user.uid, activeLetterId, {
      recipientName: summary.recipientName,
      birthdayDate: summary.birthdayDate,
      letterTitle: summary.letterTitle,
    })
      .then(() => {
        setOwnerLetters((prev) =>
          prev.some((item) => item.letterId === activeLetterId) ? prev : [summary, ...prev]
        );
      })
      .catch((err: unknown) => {
        console.error('Could not add existing letter to sidebar index:', err);
      });
  }, [activeLetterId, cloudLoaded, existsInCloud, isOwner, lettersLoading, ownerLetters, user]);

  // One-time automatic migration: only for legacy default letter if owner had local uploaded photos before cloud sync existed
  useEffect(() => {
    if (
      activeLetterId !== DEFAULT_KEEPSAKE_ID ||
      !cloudLoaded ||
      !isOwner ||
      !user ||
      photoMetaExistsInCloud ||
      autoPhotoSyncAttemptedRef.current
    ) {
      return;
    }
    const hasLegacyLocalUploads = config.memories.some((m) => m.imageUrl.startsWith('data:'));
    if (!hasLegacyLocalUploads) return;

    autoPhotoSyncAttemptedRef.current = true;
    setPhotoUploadStatus('Syncing existing photos…');
    setPhotoSyncError(null);
    setSaveStatus('saving');
    setSaveError(null);
    syncLocalDataPhotosToCloud(
      user.uid,
      config.memories,
      (done, total) => {
        setPhotoUploadStatus(`Syncing existing photos… (${done}/${total})`);
      },
      activeLetterId
    )
      .then((res) => {
        if (activeLetterIdRef.current !== activeLetterId) return;
        cloudPhotoIdsRef.current = res.cloudIds;
        setCloudPhotoCount(res.cloudIds.length);
        setPhotoMetaExistsInCloud(true);
        setConfig((prev) => ({ ...prev, memories: res.memories }));
        setPhotoUploadStatus(null);
        setSaveStatus('saved');
      })
      .catch((err: unknown) => {
        if (activeLetterIdRef.current !== activeLetterId) return;
        const msg = formatFriendlyError(err, 'Could not sync photos online.');
        setPhotoUploadStatus(null);
        setPhotoSyncError(msg);
        setSaveError(msg);
        setSaveStatus('error');
      });
  }, [activeLetterId, cloudLoaded, config.memories, isOwner, photoMetaExistsInCloud, user]);

  // Debounced cloud save strictly when verified owner edits greeting text/settings
  // NEVER overwrite cloud data if the initial cloud load failed!
  useEffect(() => {
    if (!cloudLoaded || cloudLoadError || !dirtyRef.current || !isOwner || !user) return;
    const targetId = activeLetterId;
    setSaveStatus('saving');
    setSaveError(null);
    const timer = window.setTimeout(() => {
      dirtyRef.current = false;
      saveOwnerKeepsake(user.uid, config, existsInCloud, targetId)
        .then(async () => {
          void setCachedLetter(targetId, true, {
            recipientName: config.recipientName,
            senderName: config.senderName,
            birthdayDate: config.birthdayDate,
            turningAge: config.turningAge,
            letterTitle: config.letterTitle,
            letterSalutation: config.letterSalutation,
            letterBody: config.letterBody,
            letterSignOff: config.letterSignOff,
            secretWish: config.secretWish,
            selectedSongId: config.selectedSongId,
            slideshowIntervalSec: config.slideshowIntervalSec,
            animationTheme: config.animationTheme,
          });
          invalidateServerKeepsakeCache(targetId);
          await upsertOwnerLetterIndex(user.uid, targetId, {
            recipientName: config.recipientName || 'Untitled',
            birthdayDate: config.birthdayDate || '',
            letterTitle: config.letterTitle || '',
          }).catch(() => {});
          if (activeLetterIdRef.current !== targetId) return;
          setExistsInCloud(true);
          setSaveStatus('saved');
          setOwnerLetters((prev) => {
            const summary: OwnerLetterSummary = {
              letterId: targetId,
              recipientName: config.recipientName || 'Untitled',
              birthdayDate: config.birthdayDate || '',
              letterTitle: config.letterTitle || '',
              updatedAtMs: Date.now(),
            };
            const others = prev.filter((item) => item.letterId !== targetId);
            return [summary, ...others];
          });
        })
        .catch((err: unknown) => {
          if (activeLetterIdRef.current !== targetId) return;
          setSaveError(formatFriendlyError(err, 'Could not save changes online.'));
          setSaveStatus('error');
        });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [activeLetterId, config, cloudLoadError, cloudLoaded, existsInCloud, isOwner, user]);

  // Debounced cloud save for slideshow order, captions, dates, and deletions
  useEffect(() => {
    if (!cloudLoaded || cloudLoadError || !photoDirtyRef.current || !isOwner || !user || photoUploadStatus) return;
    const targetId = activeLetterId;
    setSaveStatus('saving');
    setPhotoSyncError(null);
    const timer = window.setTimeout(() => {
      photoDirtyRef.current = false;
      savePhotoManifestToCloud(
        user.uid,
        config.memories,
        photoMetaExistsInCloud,
        cloudPhotoIdsRef.current,
        targetId
      )
        .then((res) => {
          invalidateServerKeepsakeCache(targetId);
          if (activeLetterIdRef.current !== targetId) return;
          cloudPhotoIdsRef.current = res.cloudIds;
          setCloudPhotoCount(res.cloudIds.length);
          setPhotoMetaExistsInCloud(true);
          setSaveStatus('saved');
        })
        .catch((err: unknown) => {
          if (activeLetterIdRef.current !== targetId) return;
          const msg = formatFriendlyError(err, 'Could not update photos online.');
          setPhotoSyncError(msg);
          setSaveError(msg);
          setSaveStatus('error');
        });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [activeLetterId, config.memories, cloudLoadError, cloudLoaded, isOwner, photoMetaExistsInCloud, photoUploadStatus, user]);

  // Sync track selection & subscribe to audio state
  useEffect(() => {
    soundtrackEngine.setTrack(config.selectedSongId);
  }, [config.selectedSongId]);

  useEffect(() => {
    const unsub = soundtrackEngine.subscribe(() => {
      setAudioState(soundtrackEngine.getState());
    });
    return unsub;
  }, []);

  // Start playback once cloud config is loaded so uploaded songs never get drowned by default piano
  useEffect(() => {
    if (!cloudLoaded || initialPlayDoneRef.current) return;
    initialPlayDoneRef.current = true;
    soundtrackEngine.setTrack(config.selectedSongId);
    soundtrackEngine.play();
  }, [cloudLoaded, config.selectedSongId]);

  // Keep unlocking suspended mobile AudioContext / HTMLAudioElement until audio genuinely plays
  useEffect(() => {
    const unlockOnGesture = (event: Event) => {
      const target = event.target as HTMLElement | null;
      // Do not race with explicit button clicks (e.g., Play/Pause/Mute controls)
      if (target && target.closest('button, a, input, textarea, [role="dialog"]')) {
        return;
      }
      const state = soundtrackEngine.getState();
      if (state.isPlaying) {
        window.removeEventListener('pointerdown', unlockOnGesture);
        window.removeEventListener('touchend', unlockOnGesture);
        window.removeEventListener('keydown', unlockOnGesture);
        return;
      }
      soundtrackEngine.unlock();
    };

    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('touchend', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture);

    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('touchend', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
    };
  }, []);

  // Persist local draft only when cloud loaded cleanly so quota errors never overwrite local backup with "Maya"
  useEffect(() => {
    if (
      isOwner &&
      cloudLoaded &&
      !cloudLoadError &&
      activeLetterId === DEFAULT_KEEPSAKE_ID
    ) {
      saveConfig(config);
    }
  }, [activeLetterId, cloudLoadError, cloudLoaded, config, isOwner]);

  useEffect(() => {
    document.title = config.recipientName
      ? `For ${config.recipientName} — Happy Birthday`
      : 'Happy Birthday Letter';
  }, [config.recipientName]);

  const handleUpdateConfig = useCallback(
    (updater: (prev: BirthdayConfig) => BirthdayConfig) => {
      if (!isOwner) return;
      setSaveStatus('idle');
      setConfig((prev) => {
        const next = updater(prev);
        if (next.memories !== prev.memories) {
          photoDirtyRef.current = true;
        } else {
          dirtyRef.current = true;
        }
        return next;
      });
    },
    [isOwner]
  );

  const handleReplayEnvelope = useCallback(() => {
    setIsLetterHidden(false);
    setEnvelopeFinished(false);
    setEnvelopeKey((k) => k + 1);
  }, []);

  const handleEnvelopeComplete = useCallback(() => {
    setEnvelopeFinished(true);
    setBurstRequest({ id: Date.now(), intensity: 'normal' });
  }, []);

  const handleUnlockAudio = useCallback(() => {
    soundtrackEngine.startFromUserGesture();
  }, []);

  const handleToggleAudio = useCallback(() => {
    soundtrackEngine.toggle();
  }, []);

  const handleUploadCustomSong = useCallback(
    async (file: File): Promise<string> => {
      if (!isOwner || !user) {
        throw new Error('Please sign in as the owner to upload a song.');
      }

      // Immediately preview locally while uploading to cloud
      const localName = file.name.replace(/\.[^.]+$/, '') || 'Custom Song';
      soundtrackEngine.setCustomAudioFile(file);
      setConfig((prev) => ({
        ...prev,
        selectedSongId: 'custom' as SongPresetId,
        customSongName: localName,
      }));
      soundtrackEngine.play();

      const targetId = activeLetterId;
      setSongUploadStatus('Preparing song…');
      setSaveStatus('saving');
      setSaveError(null);
      try {
        const result = await uploadCustomAudioToCloud(
          user.uid,
          file,
          (done, total) => {
            setSongUploadStatus(`Uploading song… (${done}/${total})`);
          },
          targetId
        );
        const nextConfig: BirthdayConfig = {
          ...config,
          selectedSongId: 'custom' as SongPresetId,
          customSongName: result.fileName,
        };
        // Save this letter immediately so there is zero debounce race when copying its unique link
        await saveOwnerKeepsake(user.uid, nextConfig, existsInCloud, targetId);
        invalidateServerKeepsakeCache(targetId);
        await upsertOwnerLetterIndex(user.uid, targetId, {
          recipientName: nextConfig.recipientName || 'Untitled',
          birthdayDate: nextConfig.birthdayDate || '',
          letterTitle: nextConfig.letterTitle || '',
        }).catch(() => {});
        if (activeLetterIdRef.current !== targetId) {
          return `Saved "${result.fileName}" online!`;
        }
        setExistsInCloud(true);
        setCloudSongName(result.fileName);
        dirtyRef.current = false;
        setConfig((prev) => ({
          ...prev,
          selectedSongId: 'custom' as SongPresetId,
          customSongName: result.fileName,
        }));
        setSongUploadStatus(null);
        setSaveStatus('saved');
        return `Saved "${result.fileName}" online — your friend will hear it too!`;
      } catch (err) {
        const msg = formatFriendlyError(err, 'Could not upload audio file online.');
        setSongUploadStatus(null);
        setSaveError(msg);
        setSaveStatus('error');
        throw new Error(msg);
      }
    },
    [activeLetterId, config, existsInCloud, isOwner, user]
  );

  const handleUploadPhotos = useCallback(
    async (files: File[]): Promise<string> => {
      if (!isOwner || !user) {
        throw new Error('Please sign in as the owner to upload photos.');
      }

      const remaining = Math.max(0, MAX_CLOUD_PHOTOS - config.memories.length);
      if (remaining === 0) {
        throw new Error(`Maximum of ${MAX_CLOUD_PHOTOS} photos reached. Remove one to add more.`);
      }

      const targetId = activeLetterId;
      const batch = files.slice(0, remaining);
      setPhotoUploadStatus(`Uploading photo 1/${batch.length}…`);
      setSaveStatus('saving');

      const uploadedSlides: MemorySlide[] = [];
      try {
        for (let i = 0; i < batch.length; i += 1) {
          const file = batch[i];
          setPhotoUploadStatus(`Uploading photo ${i + 1}/${batch.length}…`);
          const compressed = await compressImageFile(file);
          const { photoId, dataUrl } = await uploadPhotoToCloud(
            user.uid,
            compressed,
            undefined,
            targetId
          );
          const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
          uploadedSlides.push({
            id: photoId,
            imageUrl: dataUrl,
            title: cleanTitle || 'Favorite Memory',
            date: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
            location: '',
            caption: '',
          });
        }

        const nextMemories = [...config.memories, ...uploadedSlides];
        const saved = await savePhotoManifestToCloud(
          user.uid,
          nextMemories,
          photoMetaExistsInCloud,
          cloudPhotoIdsRef.current,
          targetId
        );
        invalidateServerKeepsakeCache(targetId);
        if (activeLetterIdRef.current !== targetId) {
          return `Saved ${uploadedSlides.length} photo${uploadedSlides.length > 1 ? 's' : ''} online!`;
        }
        cloudPhotoIdsRef.current = saved.cloudIds;
        setCloudPhotoCount(saved.cloudIds.length);
        setPhotoMetaExistsInCloud(true);
        setPhotoSyncError(null);
        photoDirtyRef.current = false;
        setConfig((prev) => ({
          ...prev,
          memories: [...prev.memories, ...uploadedSlides].slice(0, MAX_CLOUD_PHOTOS),
        }));
        setPhotoUploadStatus(null);
        setSaveStatus('saved');

        const truncatedNote =
          files.length > batch.length ? ` (capped at ${MAX_CLOUD_PHOTOS} photos)` : '';
        return `Saved ${uploadedSlides.length} photo${uploadedSlides.length > 1 ? 's' : ''} online${truncatedNote} — your friend will see them slide too!`;
      } catch (err) {
        // Persist any photos that already uploaded before the error occurred
        if (uploadedSlides.length > 0) {
          const partialMemories = [...config.memories, ...uploadedSlides];
          try {
            const saved = await savePhotoManifestToCloud(
              user.uid,
              partialMemories,
              photoMetaExistsInCloud,
              cloudPhotoIdsRef.current,
              targetId
            );
            if (activeLetterIdRef.current === targetId) {
              cloudPhotoIdsRef.current = saved.cloudIds;
              setCloudPhotoCount(saved.cloudIds.length);
              setPhotoMetaExistsInCloud(true);
              setConfig((prev) => ({
                ...prev,
                memories: [...prev.memories, ...uploadedSlides].slice(0, MAX_CLOUD_PHOTOS),
              }));
            }
          } catch {
            // Surface original error below
          }
        }
        const msg = formatFriendlyError(err, 'Could not upload photos online.');
        setPhotoUploadStatus(null);
        setPhotoSyncError(msg);
        setSaveError(msg);
        setSaveStatus('error');
        throw new Error(msg);
      }
    },
    [activeLetterId, config.memories, isOwner, photoMetaExistsInCloud, user]
  );

  const handleSyncPhotosNow = useCallback(async (): Promise<string> => {
    if (!isOwner || !user) {
      throw new Error('Please sign in as the owner to save photos online.');
    }
    const targetId = activeLetterId;
    setPhotoSyncError(null);
    setSaveStatus('saving');
    setPhotoUploadStatus('Saving photos online…');
    try {
      const uploadedList: MemorySlide[] = [];
      let uploadedNew = 0;
      const cloudSet = new Set(cloudPhotoIdsRef.current);

      for (const mem of config.memories.slice(0, MAX_CLOUD_PHOTOS)) {
        if (mem.imageUrl.startsWith('data:') && !cloudSet.has(mem.id)) {
          uploadedNew += 1;
          setPhotoUploadStatus(`Saving photo ${uploadedNew} online…`);
          const { photoId, dataUrl } = await uploadPhotoToCloud(
            user.uid,
            mem.imageUrl,
            mem.id,
            targetId
          );
          uploadedList.push({ ...mem, id: photoId, imageUrl: dataUrl });
        } else {
          uploadedList.push(mem);
        }
      }

      const saved = await savePhotoManifestToCloud(
        user.uid,
        uploadedList,
        photoMetaExistsInCloud,
        cloudPhotoIdsRef.current,
        targetId
      );
      if (activeLetterIdRef.current !== targetId) {
        return `All ${saved.cloudIds.length} uploaded photo${saved.cloudIds.length === 1 ? '' : 's'} saved online!`;
      }
      cloudPhotoIdsRef.current = saved.cloudIds;
      setCloudPhotoCount(saved.cloudIds.length);
      setPhotoMetaExistsInCloud(true);
      photoDirtyRef.current = false;
      setConfig((prev) => ({ ...prev, memories: uploadedList }));
      setPhotoUploadStatus(null);
      setSaveStatus('saved');
      return `All ${saved.cloudIds.length} uploaded photo${saved.cloudIds.length === 1 ? '' : 's'} saved online!`;
    } catch (err) {
      const msg = formatFriendlyError(err, 'Could not save photos online.');
      setPhotoUploadStatus(null);
      setPhotoSyncError(msg);
      setSaveError(msg);
      setSaveStatus('error');
      throw new Error(msg);
    }
  }, [activeLetterId, config.memories, isOwner, photoMetaExistsInCloud, user]);

  const handleSelectLetter = useCallback(
    (letterId: string) => {
      if (letterId === activeLetterIdRef.current) {
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          setSidebarOpen(false);
        }
        return;
      }
      replaceLetterQueryParam(letterId);
      setActiveLetterId(letterId);
      setIsPreviewingAsFriend(false);
      setIsLetterHidden(false);
      setEnvelopeFinished(true);
      void loadLetterById(letterId, true);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    },
    [loadLetterById]
  );

  const handleCreateLetter = useCallback(
    async (recipientName: string, birthdayDate: string): Promise<void> => {
      if (!isOwner || !user) {
        throw new Error('Please sign in as the owner to create a letter.');
      }
      setCreatingLetter(true);
      try {
        const newId = generateUniqueLetterId(recipientName);
        const freshConfig: BirthdayConfig = {
          ...DEFAULT_BIRTHDAY_CONFIG,
          recipientName,
          senderName: config.senderName || 'With love',
          birthdayDate,
          turningAge: '',
          letterTitle: `Happy Birthday, ${recipientName}`,
          letterSalutation: `Dear ${recipientName},`,
          letterBody: `Wishing you the warmest, happiest birthday filled with laughter, calm moments, and everything you've been hoping for.\n\nWrite your personal message for ${recipientName} here.`,
          letterSignOff: config.letterSignOff || 'With love,',
          secretWish: `May this new year bring you endless joy, ${recipientName}.`,
          selectedSongId: 'happy-birthday-piano',
          customSongName: '',
          slideshowIntervalSec: config.slideshowIntervalSec || 7,
          animationTheme: config.animationTheme || 'lanterns',
          memories: DEFAULT_BIRTHDAY_CONFIG.memories,
        };

        await saveOwnerKeepsake(user.uid, freshConfig, false, newId);
        void setCachedLetter(newId, true, {
          recipientName: freshConfig.recipientName,
          senderName: freshConfig.senderName,
          birthdayDate: freshConfig.birthdayDate,
          turningAge: freshConfig.turningAge,
          letterTitle: freshConfig.letterTitle,
          letterSalutation: freshConfig.letterSalutation,
          letterBody: freshConfig.letterBody,
          letterSignOff: freshConfig.letterSignOff,
          secretWish: freshConfig.secretWish,
          selectedSongId: freshConfig.selectedSongId,
          slideshowIntervalSec: freshConfig.slideshowIntervalSec,
          animationTheme: freshConfig.animationTheme,
        });
        await upsertOwnerLetterIndex(user.uid, newId, {
          recipientName: freshConfig.recipientName,
          birthdayDate: freshConfig.birthdayDate,
          letterTitle: freshConfig.letterTitle,
        });

        loadRequestRef.current += 1;
        soundtrackEngine.clearCustomAudio();
        soundtrackEngine.setTrack('happy-birthday-piano');
        soundtrackEngine.play();

        replaceLetterQueryParam(newId);
        dirtyRef.current = false;
        photoDirtyRef.current = false;
        cloudPhotoIdsRef.current = [];
        autoPhotoSyncAttemptedRef.current = false;

        setActiveLetterId(newId);
        setCloudLoadError(null);
        setHasDisplayableLetter(true);
        setConfig(freshConfig);
        setExistsInCloud(true);
        setCloudLoaded(true);
        setPhotoMetaExistsInCloud(false);
        setCloudPhotoCount(0);
        setCloudSongName(null);
        setPhotoSyncError(null);
        setSaveError(null);
        setSaveStatus('saved');
        setActiveSlideIndex(0);
        setIsPreviewingAsFriend(false);
        setIsLetterHidden(false);
        setEnvelopeFinished(true);
        setOwnerLetters((prev) => [
          {
            letterId: newId,
            recipientName: freshConfig.recipientName,
            birthdayDate: freshConfig.birthdayDate,
            letterTitle: freshConfig.letterTitle,
            updatedAtMs: Date.now(),
          },
          ...prev.filter((item) => item.letterId !== newId),
        ]);
        setSidebarOpen(false);
        setEditorTab('letter');
        setEditorOpen(true);
      } finally {
        setCreatingLetter(false);
      }
    },
    [config.animationTheme, config.letterSignOff, config.senderName, config.slideshowIntervalSec, isOwner, user]
  );

  const handleDeleteLetter = useCallback(
    async (letterId: string): Promise<void> => {
      if (!isOwner || !user) return;
      await deleteOwnerLetterIndex(user.uid, letterId);
      await Promise.all([
        deleteAllPhotosFromCloud(letterId),
        deleteCustomAudioFromCloud(letterId),
        deleteCachedLetterAssets(letterId),
      ]);
      await deleteOwnerKeepsake(letterId);
      invalidateServerKeepsakeCache(letterId);

      const remaining = ownerLetters.filter((item) => item.letterId !== letterId);
      setOwnerLetters(remaining);

      if (activeLetterIdRef.current === letterId) {
        const nextId = remaining[0]?.letterId || DEFAULT_KEEPSAKE_ID;
        replaceLetterQueryParam(nextId);
        setActiveLetterId(nextId);
        void loadLetterById(nextId, true);
      }
    },
    [isOwner, loadLetterById, ownerLetters, user]
  );

  const handleResetDefaults = useCallback(() => {
    if (!isOwner) return;
    if (activeLetterId === DEFAULT_KEEPSAKE_ID) {
      clearSavedConfig();
    }
    if (window.location.hash.startsWith('#wish=')) {
      replaceLetterQueryParam(activeLetterId);
    }
    dirtyRef.current = true;
    photoDirtyRef.current = true;
    setConfig(DEFAULT_BIRTHDAY_CONFIG);
    setActiveSlideIndex(0);
    setIsPreviewingAsFriend(false);
  }, [activeLetterId, isOwner]);

  const handleSignOut = useCallback(async () => {
    setEditorOpen(false);
    setSidebarOpen(false);
    setIsPreviewingAsFriend(false);
    await signOut(auth);
  }, []);

  const handleOwnerVerified = useCallback(() => {
    setSignInModalOpen(false);
    setIsPreviewingAsFriend(false);
    setEditorTab('letter');
    setEditorOpen(true);
  }, []);

  const firstPreviewLine =
    config.letterBody.split(/\n\s*\n/)[0]?.trim() || 'Wishing you the warmest birthday.';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#161412]">
      {/* 1. Dreamy Background Photo Slideshow (wait for cloud photos so built-in samples don't flash) */}
      <BackdropSlideshow
        memories={cloudLoaded ? config.memories : []}
        activeIndex={activeSlideIndex}
        onChangeIndex={setActiveSlideIndex}
        isPlaying={isSlideshowPlaying}
        intervalSec={config.slideshowIntervalSec}
        isLetterOpen={envelopeFinished}
      />

      {/* 2. Soft Ambient Atmosphere & Gentle Celebration Burst */}
      <CelebrationCanvas
        theme={config.animationTheme}
        burstRequest={burstRequest}
      />

      {/* 2b. Top-Left Corner: Owner-Only Toggle for Hideable Letters Sidebar */}
      {isOwner && !isPreviewingAsFriend && !sidebarOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="fixed top-4 left-5 z-40 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#161412]/65 hover:bg-[#161412]/85 text-[#FAF9F6] border border-white/15 backdrop-blur-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          aria-label="Open your letters sidebar"
        >
          <PanelLeft className="w-3.5 h-3.5" />
          <span>Letters</span>
          {ownerLetters.length > 0 && (
            <span className="text-[11px] text-white/70">{ownerLetters.length}</span>
          )}
        </button>
      )}

      {/* 3. Top-Right Corner: Quiet Lock Icon for Receiver / Customize & Sign Out for Owner */}
      <div className="fixed top-4 right-5 z-40 flex items-center gap-2">
        {isOwner && !isPreviewingAsFriend ? (
          <>
            <button
              type="button"
              onClick={() => {
                setEditorTab('letter');
                setEditorOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#161412]/65 hover:bg-[#161412]/85 text-[#FAF9F6] border border-white/15 backdrop-blur-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <PencilLine className="w-3.5 h-3.5" />
              Customize
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#161412]/65 hover:bg-[#161412]/85 text-[#FAF9F6]/80 hover:text-white border border-white/15 backdrop-blur-md transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </>
        ) : isOwner && isPreviewingAsFriend ? (
          <button
            type="button"
            onClick={() => setIsPreviewingAsFriend(false)}
            className="px-3 py-1.5 rounded-full text-[11px] font-medium text-white/55 hover:text-white bg-black/25 hover:bg-black/45 transition-colors cursor-pointer"
          >
            Exit Preview
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSignInModalOpen(true)}
            aria-label="Owner sign in to customize"
            title="Owner sign in"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full text-white/35 hover:text-white/90 hover:bg-black/35 transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* 4. Honest Retry Notice when cloud quota is temporarily reached and no local cache exists */}
      {cloudLoaded && cloudLoadError && !hasDisplayableLetter && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-6 bg-[#161412]/80 backdrop-blur-sm">
          <div className="max-w-sm w-full rounded-2xl bg-[#FCFBF8] text-[#1C1917] p-7 text-center shadow-2xl border border-[#1C1917]/10">
            <h1 className="font-display text-2xl font-semibold">Temporarily unavailable</h1>
            <p className="mt-2.5 text-sm text-[#57534E] leading-relaxed">
              {cloudLoadError}
            </p>
            <button
              type="button"
              onClick={() => void loadLetterById(activeLetterId, false)}
              className="mt-5 px-5 py-2.5 rounded-full bg-[#C83E4D] hover:bg-[#AE303E] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Try Again
            </button>
          </div>
        </div>
      )}

      {/* 4b. Arriving Envelope (auto-opens if audio plays, otherwise waits for one tap to start music) */}
      {hasDisplayableLetter && !envelopeFinished && (
        <EnvelopeIntro
          key={envelopeKey}
          recipientName={config.recipientName}
          senderName={config.senderName}
          birthdayDate={config.birthdayDate}
          letterSalutation={config.letterSalutation}
          letterPreviewLine={firstPreviewLine}
          isAudioPlaying={audioState.isPlaying}
          onUnlockAudio={handleUnlockAudio}
          onComplete={handleEnvelopeComplete}
        />
      )}

      {/* 5. Open Floating Birthday Letter */}
      <FloatingLetterCard
        config={config}
        isVisible={hasDisplayableLetter && envelopeFinished && !isLetterHidden && !cakeOpen}
        onRevealWish={() => setBurstRequest({ id: Date.now(), intensity: 'grand' })}
        onOpenCake={() => setCakeOpen(true)}
      />

      {/* 6. Minimal Floating Bottom Bar */}
      {hasDisplayableLetter && envelopeFinished && (
        <SimpleControlsBar
          selectedSongId={config.selectedSongId}
          customSongName={config.customSongName}
          isAudioPlaying={audioState.isPlaying}
          isAudioBlocked={audioState.autoplayBlocked}
          isMuted={audioState.muted}
          onToggleAudio={handleToggleAudio}
          onToggleMute={() => soundtrackEngine.toggleMute()}
          activeSlideIndex={activeSlideIndex}
          memories={config.memories}
          isSlideshowPlaying={isSlideshowPlaying}
          onPrevSlide={() => {
            if (config.memories.length === 0) return;
            setActiveSlideIndex(
              (activeSlideIndex - 1 + config.memories.length) % config.memories.length
            );
          }}
          onNextSlide={() => {
            if (config.memories.length === 0) return;
            setActiveSlideIndex((activeSlideIndex + 1) % config.memories.length);
          }}
          onToggleSlideshow={() => setIsSlideshowPlaying((p) => !p)}
          isLetterHidden={isLetterHidden}
          onToggleHideLetter={() => setIsLetterHidden((p) => !p)}
          onReplayEnvelope={handleReplayEnvelope}
          onOpenCake={() => setCakeOpen(true)}
        />
      )}

      {/* 7. Interactive Birthday Cake with Microphone Blow Detection */}
      <CakeBlowModal
        isOpen={cakeOpen}
        recipientName={config.recipientName}
        secretWish={config.secretWish}
        onClose={() => setCakeOpen(false)}
        onAllCandlesBlown={() => setBurstRequest({ id: Date.now(), intensity: 'grand' })}
      />

      {/* 8. Owner Sign-In Modal (only triggered when clicking the quiet lock icon) */}
      <OwnerSignInModal
        isOpen={signInModalOpen}
        user={user}
        onClose={() => setSignInModalOpen(false)}
        onOwnerVerified={handleOwnerVerified}
      />

      {/* 9. Hideable Owner-Only Sidebar for All Created Letters */}
      {isOwner && !isPreviewingAsFriend && (
        <LettersSidebar
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          letters={ownerLetters}
          activeLetterId={activeLetterId}
          isLoading={lettersLoading}
          isCreating={creatingLetter}
          onSelectLetter={handleSelectLetter}
          onCreateLetter={handleCreateLetter}
          onDeleteLetter={handleDeleteLetter}
        />
      )}

      {/* 10. Simple 3-Tab Editor Drawer (only rendered/accessible for verified owner) */}
      {isOwner && (
        <SimpleEditorDrawer
          isOpen={editorOpen}
          activeTab={editorTab}
          onChangeTab={setEditorTab}
          onClose={() => setEditorOpen(false)}
          config={config}
          onUpdateConfig={handleUpdateConfig}
          onUploadPhotos={handleUploadPhotos}
          onSyncPhotosNow={handleSyncPhotosNow}
          photoUploadStatus={photoUploadStatus}
          cloudPhotoCount={cloudPhotoCount}
          photoSyncError={photoSyncError}
          onUploadCustomSong={handleUploadCustomSong}
          songUploadStatus={songUploadStatus}
          cloudSongName={cloudSongName}
          hasCustomAudio={audioState.hasCustomAudio}
          onReplayEnvelope={handleReplayEnvelope}
          onPreviewAsFriend={() => {
            setIsPreviewingAsFriend(true);
            setSidebarOpen(false);
            handleReplayEnvelope();
          }}
          onResetDefaults={handleResetDefaults}
          onSignOut={() => void handleSignOut()}
          ownerEmail={user?.email}
          saveStatus={cloudLoadError ? 'error' : saveStatus}
          saveError={cloudLoadError || saveError}
          activeLetterId={activeLetterId}
          shareUrl={buildLetterShareUrl(activeLetterId)}
          onToggleLettersSidebar={() => setSidebarOpen((p) => !p)}
          isLettersSidebarOpen={sidebarOpen}
        />
      )}
    </div>
  );
};

export function App() {
  return (
    <ErrorBoundary>
      <KeepsakeApp />
    </ErrorBoundary>
  );
}

export default App;
