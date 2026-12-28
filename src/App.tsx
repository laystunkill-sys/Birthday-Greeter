import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { Lock, LogOut, PencilLine } from 'lucide-react';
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
import { CakeBlowModal } from './components/CakeBlowModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OwnerSignInModal } from './components/OwnerSignInModal';
import { auth, OWNER_EMAIL } from './firebase/config';
import { loadPublicKeepsake, saveOwnerKeepsake } from './firebase/keepsakeService';
import {
  checkCloudAudioMeta,
  loadCustomAudioFromCloud,
  uploadCustomAudioToCloud,
} from './firebase/audioService';
import {
  loadCloudPhotos,
  MAX_CLOUD_PHOTOS,
  savePhotoManifestToCloud,
  syncLocalDataPhotosToCloud,
  uploadPhotoToCloud,
} from './firebase/photoService';

function formatFriendlyError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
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

const KeepsakeApp: React.FC = () => {
  const [config, setConfig] = useState<BirthdayConfig>(() => loadSavedConfig());
  const [cloudLoaded, setCloudLoaded] = useState(false);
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

  // Auth state (receiver never needs to sign in!)
  const [user, setUser] = useState<User | null>(null);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const isOwner = Boolean(user && user.emailVerified && user.email === OWNER_EMAIL);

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

  // Subscribe to Firebase Auth changes (never blocks the receiver)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!(currentUser && currentUser.emailVerified && currentUser.email === OWNER_EMAIL)) {
        setEditorOpen(false);
      }
    });
    return unsubscribe;
  }, []);

  // Load the live published greeting, uploaded photos, and custom song from Firestore
  useEffect(() => {
    // Strip any legacy #wish=... hash so the live cloud greeting, photos, and song always load!
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#wish=')) {
      window.history.replaceState(null, '', window.location.pathname);
    }

    let active = true;
    Promise.all([
      loadPublicKeepsake(),
      loadCloudPhotos().catch((err: unknown) => {
        console.error('Could not load cloud photos:', err);
        return { exists: false, memories: null, cloudIds: [] };
      }),
      checkCloudAudioMeta(),
    ])
      .then(async ([result, photoResult, audioMeta]) => {
        if (!active) return;
        setExistsInCloud(result.exists);
        const cloudData = result.data;

        if (audioMeta) {
          setCloudSongName(audioMeta.fileName);
        }

        if (photoResult.exists) {
          setPhotoMetaExistsInCloud(true);
          cloudPhotoIdsRef.current = photoResult.cloudIds;
          setCloudPhotoCount(photoResult.cloudIds.length);
        }
        const cloudMemories =
          photoResult.exists && photoResult.memories && photoResult.memories.length > 0
            ? photoResult.memories
            : null;

        const shouldLoadCustomAudio =
          cloudData?.selectedSongId === 'custom' ||
          (!cloudData && Boolean(audioMeta));

        if (shouldLoadCustomAudio) {
          soundtrackEngine.setTrack('custom');
          setConfig((prev) => ({
            ...prev,
            ...(cloudData || {}),
            selectedSongId: 'custom',
            ...(audioMeta ? { customSongName: audioMeta.fileName } : {}),
            ...(cloudMemories ? { memories: cloudMemories } : {}),
          }));
          if (cloudMemories) {
            setActiveSlideIndex((prev) => (prev >= cloudMemories.length ? 0 : prev));
          }
          setCloudLoaded(true);

          // Fetch the owner's uploaded song from Firestore chunks so ANY phone/receiver hears it!
          try {
            const cloudAudio = await loadCustomAudioFromCloud();
            if (!active) return;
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
            } else {
              // No cloud audio uploaded yet — fall back gracefully to piano
              setCloudSongName(null);
              setConfig((prev) => ({ ...prev, selectedSongId: 'happy-birthday-piano' }));
              soundtrackEngine.setTrack('happy-birthday-piano');
              soundtrackEngine.play();
            }
          } catch (err) {
            console.error('Could not load uploaded audio:', err);
            if (!active) return;
            soundtrackEngine.setTrack('happy-birthday-piano');
            soundtrackEngine.play();
          }
          return;
        }

        if (cloudData || cloudMemories) {
          setConfig((prev) => ({
            ...prev,
            ...(cloudData || {}),
            ...(cloudMemories ? { memories: cloudMemories } : {}),
          }));
          if (cloudMemories) {
            setActiveSlideIndex((prev) => (prev >= cloudMemories.length ? 0 : prev));
          }
        }
        setCloudLoaded(true);
      })
      .catch((err: unknown) => {
        console.error('Could not load keepsake from cloud:', err);
        if (active) setCloudLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // One-time automatic migration: if owner already had local uploaded photos before cloud sync existed
  useEffect(() => {
    if (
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
    syncLocalDataPhotosToCloud(user.uid, config.memories, (done, total) => {
      setPhotoUploadStatus(`Syncing existing photos… (${done}/${total})`);
    })
      .then((res) => {
        cloudPhotoIdsRef.current = res.cloudIds;
        setCloudPhotoCount(res.cloudIds.length);
        setPhotoMetaExistsInCloud(true);
        setConfig((prev) => ({ ...prev, memories: res.memories }));
        setPhotoUploadStatus(null);
        setSaveStatus('saved');
      })
      .catch((err: unknown) => {
        const msg = formatFriendlyError(err, 'Could not sync photos online.');
        setPhotoUploadStatus(null);
        setPhotoSyncError(msg);
        setSaveError(msg);
        setSaveStatus('error');
      });
  }, [cloudLoaded, config.memories, isOwner, photoMetaExistsInCloud, user]);

  // Debounced cloud save strictly when verified owner edits greeting text/settings
  useEffect(() => {
    if (!cloudLoaded || !dirtyRef.current || !isOwner || !user) return;
    setSaveStatus('saving');
    setSaveError(null);
    const timer = window.setTimeout(() => {
      dirtyRef.current = false;
      saveOwnerKeepsake(user.uid, config, existsInCloud)
        .then(() => {
          setExistsInCloud(true);
          setSaveStatus('saved');
        })
        .catch((err: unknown) => {
          setSaveError(formatFriendlyError(err, 'Could not save changes online.'));
          setSaveStatus('error');
        });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [config, cloudLoaded, existsInCloud, isOwner, user]);

  // Debounced cloud save for slideshow order, captions, dates, and deletions
  useEffect(() => {
    if (!cloudLoaded || !photoDirtyRef.current || !isOwner || !user || photoUploadStatus) return;
    setSaveStatus('saving');
    setPhotoSyncError(null);
    const timer = window.setTimeout(() => {
      photoDirtyRef.current = false;
      savePhotoManifestToCloud(
        user.uid,
        config.memories,
        photoMetaExistsInCloud,
        cloudPhotoIdsRef.current
      )
        .then((res) => {
          cloudPhotoIdsRef.current = res.cloudIds;
          setCloudPhotoCount(res.cloudIds.length);
          setPhotoMetaExistsInCloud(true);
          setSaveStatus('saved');
        })
        .catch((err: unknown) => {
          const msg = formatFriendlyError(err, 'Could not update photos online.');
          setPhotoSyncError(msg);
          setSaveError(msg);
          setSaveStatus('error');
        });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [config.memories, cloudLoaded, isOwner, photoMetaExistsInCloud, photoUploadStatus, user]);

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

  // Persist local draft only for verified owner once cloud state has settled
  useEffect(() => {
    if (isOwner && cloudLoaded) {
      saveConfig(config);
    }
  }, [cloudLoaded, config, isOwner]);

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
    soundtrackEngine.unlock();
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

      setSongUploadStatus('Preparing song…');
      setSaveStatus('saving');
      setSaveError(null);
      try {
        const result = await uploadCustomAudioToCloud(user.uid, file, (done, total) => {
          setSongUploadStatus(`Uploading song… (${done}/${total})`);
        });
        const nextConfig: BirthdayConfig = {
          ...config,
          selectedSongId: 'custom' as SongPresetId,
          customSongName: result.fileName,
        };
        // Save keepsakes/primary immediately so there is zero debounce race when copying the link
        await saveOwnerKeepsake(user.uid, nextConfig, existsInCloud);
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
    [config, existsInCloud, isOwner, user]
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

      const batch = files.slice(0, remaining);
      setPhotoUploadStatus(`Uploading photo 1/${batch.length}…`);
      setSaveStatus('saving');

      const uploadedSlides: MemorySlide[] = [];
      try {
        for (let i = 0; i < batch.length; i += 1) {
          const file = batch[i];
          setPhotoUploadStatus(`Uploading photo ${i + 1}/${batch.length}…`);
          const compressed = await compressImageFile(file);
          const { photoId, dataUrl } = await uploadPhotoToCloud(user.uid, compressed);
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
          cloudPhotoIdsRef.current
        );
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
              cloudPhotoIdsRef.current
            );
            cloudPhotoIdsRef.current = saved.cloudIds;
            setCloudPhotoCount(saved.cloudIds.length);
            setPhotoMetaExistsInCloud(true);
            setConfig((prev) => ({
              ...prev,
              memories: [...prev.memories, ...uploadedSlides].slice(0, MAX_CLOUD_PHOTOS),
            }));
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
    [config.memories, isOwner, photoMetaExistsInCloud, user]
  );

  const handleSyncPhotosNow = useCallback(async (): Promise<string> => {
    if (!isOwner || !user) {
      throw new Error('Please sign in as the owner to save photos online.');
    }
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
          const { photoId, dataUrl } = await uploadPhotoToCloud(user.uid, mem.imageUrl, mem.id);
          uploadedList.push({ ...mem, id: photoId, imageUrl: dataUrl });
        } else {
          uploadedList.push(mem);
        }
      }

      const saved = await savePhotoManifestToCloud(
        user.uid,
        uploadedList,
        photoMetaExistsInCloud,
        cloudPhotoIdsRef.current
      );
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
  }, [config.memories, isOwner, photoMetaExistsInCloud, user]);

  const handleResetDefaults = useCallback(() => {
    if (!isOwner) return;
    clearSavedConfig();
    if (window.location.hash.startsWith('#wish=')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    dirtyRef.current = true;
    photoDirtyRef.current = true;
    setConfig(DEFAULT_BIRTHDAY_CONFIG);
    setActiveSlideIndex(0);
    setIsPreviewingAsFriend(false);
  }, [isOwner]);

  const handleSignOut = useCallback(async () => {
    setEditorOpen(false);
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

      {/* 4. Arriving & Auto-Opening Envelope */}
      {!envelopeFinished && (
        <EnvelopeIntro
          key={envelopeKey}
          recipientName={config.recipientName}
          senderName={config.senderName}
          birthdayDate={config.birthdayDate}
          letterSalutation={config.letterSalutation}
          letterPreviewLine={firstPreviewLine}
          onUnlockAudio={handleUnlockAudio}
          onComplete={handleEnvelopeComplete}
        />
      )}

      {/* 5. Open Floating Birthday Letter */}
      <FloatingLetterCard
        config={config}
        isVisible={envelopeFinished && !isLetterHidden && !cakeOpen}
        onRevealWish={() => setBurstRequest({ id: Date.now(), intensity: 'grand' })}
        onOpenCake={() => setCakeOpen(true)}
      />

      {/* 6. Minimal Floating Bottom Bar */}
      {envelopeFinished && (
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

      {/* 9. Simple 3-Tab Editor Drawer (only rendered/accessible for verified owner) */}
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
            handleReplayEnvelope();
          }}
          onResetDefaults={handleResetDefaults}
          onSignOut={() => void handleSignOut()}
          ownerEmail={user?.email}
          saveStatus={saveStatus}
          saveError={saveError}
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
