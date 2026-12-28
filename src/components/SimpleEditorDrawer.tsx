import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  ImagePlus,
  LogOut,
  Music,
  PanelLeft,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  AnimationTheme,
  BirthdayConfig,
  SONG_PRESETS,
  SongPresetId,
} from '../types/birthday';
import { SafeImage } from './SafeImage';
import { DEFAULT_BIRTHDAY_CONFIG } from '../data/defaultData';

const BUILTIN_IDS = new Set(DEFAULT_BIRTHDAY_CONFIG.memories.map((m) => m.id));

export type SimpleEditorTab = 'letter' | 'photos' | 'music';

interface SimpleEditorDrawerProps {
  isOpen: boolean;
  activeTab: SimpleEditorTab;
  onChangeTab: (tab: SimpleEditorTab) => void;
  onClose: () => void;
  config: BirthdayConfig;
  onUpdateConfig: (updater: (prev: BirthdayConfig) => BirthdayConfig) => void;
  onUploadPhotos: (files: File[]) => Promise<string>;
  onSyncPhotosNow: () => Promise<string>;
  photoUploadStatus?: string | null;
  cloudPhotoCount: number;
  photoSyncError?: string | null;
  onUploadCustomSong: (file: File) => Promise<string>;
  songUploadStatus?: string | null;
  cloudSongName?: string | null;
  hasCustomAudio: boolean;
  onReplayEnvelope: () => void;
  onPreviewAsFriend: () => void;
  onResetDefaults: () => void;
  onSignOut?: () => void;
  ownerEmail?: string | null;
  saveStatus?: 'idle' | 'saving' | 'saved' | 'error';
  saveError?: string | null;
  activeLetterId: string;
  shareUrl: string;
  onToggleLettersSidebar?: () => void;
  isLettersSidebarOpen?: boolean;
}

const ATMOSPHERE_OPTIONS: { id: AnimationTheme; label: string }[] = [
  { id: 'lanterns', label: 'Warm Lanterns' },
  { id: 'confetti', label: 'Soft Confetti' },
  { id: 'starlight', label: 'Starlight' },
  { id: 'minimal', label: 'Clean & Still' },
];

export const SimpleEditorDrawer: React.FC<SimpleEditorDrawerProps> = ({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
  config,
  onUpdateConfig,
  onUploadPhotos,
  onSyncPhotosNow,
  photoUploadStatus,
  cloudPhotoCount,
  photoSyncError,
  onUploadCustomSong,
  songUploadStatus,
  cloudSongName,
  hasCustomAudio,
  onReplayEnvelope,
  onPreviewAsFriend,
  onResetDefaults,
  onSignOut,
  ownerEmail,
  saveStatus = 'idle',
  saveError,
  activeLetterId,
  shareUrl,
  onToggleLettersSidebar,
  isLettersSidebarOpen = false,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const songInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = '';
    try {
      const msg = await onUploadPhotos(files);
      flashNotice(msg);
    } catch (err: unknown) {
      flashNotice(
        err instanceof Error
          ? err.message
          : 'Could not upload one of the selected photos. Please try again.'
      );
    }
  };

  const moveMemory = (index: number, dir: -1 | 1) => {
    onUpdateConfig((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.memories.length) return prev;
      const copy = [...prev.memories];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return { ...prev, memories: copy };
    });
  };

  const deleteMemory = (id: string) => {
    onUpdateConfig((prev) => ({
      ...prev,
      memories: prev.memories.filter((m) => m.id !== id),
    }));
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      flashNotice('Direct link copied! Anyone with this link can open it without signing in.');
      window.setTimeout(() => setCopiedLink(false), 2600);
      return;
    } catch {
      // Fallback copy inside sandboxed iframes — NEVER mutate URL into #wish=...
      try {
        const temp = document.createElement('textarea');
        temp.value = shareUrl;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(temp);
        if (ok) {
          setCopiedLink(true);
          flashNotice('Direct link copied! Anyone with this link can open it without signing in.');
          window.setTimeout(() => setCopiedLink(false), 2600);
          return;
        }
      } catch {
        // Ignore and guide user to select the input below
      }
      flashNotice('Select and copy the link shown below.');
    }
  };

  const builtinCount = config.memories.filter(
    (m) => BUILTIN_IDS.has(m.id) && !m.imageUrl.startsWith('data:')
  ).length;
  const uploadedCount = config.memories.length - builtinCount;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Personalize Birthday Envelope"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-[#FCFBF8] text-[#1C1917] shadow-2xl border-l border-[#1C1917]/10 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#1C1917]/10 flex items-center justify-between gap-2 bg-white">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold truncate">
              {config.recipientName ? `For ${config.recipientName}` : 'Edit Birthday Letter'}
            </h2>
            <p className="text-[11px] text-[#78716C] mt-0.5 truncate">
              {saveStatus === 'saving'
                ? 'Saving changes…'
                : saveStatus === 'saved'
                  ? `Saved online · ?letter=${activeLetterId}`
                  : saveStatus === 'error'
                    ? saveError || 'Could not save to cloud. Please try again.'
                    : `Unique link: ?letter=${activeLetterId}`}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {onToggleLettersSidebar && (
              <button
                type="button"
                onClick={onToggleLettersSidebar}
                aria-label={isLettersSidebarOpen ? 'Hide letters sidebar' : 'Show letters sidebar'}
                title={isLettersSidebarOpen ? 'Hide letters sidebar' : 'All letters'}
                className={`inline-flex items-center gap-1 px-2.5 h-9 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isLettersSidebarOpen
                    ? 'bg-[#1C1917] text-white'
                    : 'text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3F1EC]'
                }`}
              >
                <PanelLeft className="w-3.5 h-3.5" />
                <span>Letters</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close editor"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#78716C] hover:text-[#1C1917] hover:bg-[#F3F1EC] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 3 Clean Tabs */}
        <div className="px-6 py-3 bg-white border-b border-[#1C1917]/10">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F3F1EC] rounded-lg">
            {(
              [
                { id: 'letter', label: 'Letter' },
                { id: 'photos', label: 'Photos' },
                { id: 'music', label: 'Song & Link' },
              ] as { id: SimpleEditorTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#78716C] hover:text-[#1C1917]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {notice && (
          <div className="px-6 py-2.5 bg-[#1C1917] text-white text-xs font-medium">{notice}</div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {activeTab === 'letter' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-[#57534E] mb-1">To (Friend)</span>
                  <input
                    type="text"
                    value={config.recipientName}
                    onChange={(e) => {
                      const next = e.target.value;
                      onUpdateConfig((prev) => ({
                        ...prev,
                        recipientName: next,
                        letterSalutation: `Dearest ${next || 'Friend'},`,
                      }));
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#1C1917]/15 rounded-lg focus:outline-none focus:border-[#C83E4D]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[#57534E] mb-1">From (You)</span>
                  <input
                    type="text"
                    value={config.senderName}
                    onChange={(e) =>
                      onUpdateConfig((prev) => ({ ...prev, senderName: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-[#1C1917]/15 rounded-lg focus:outline-none focus:border-[#C83E4D]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-[#57534E] mb-1">Date</span>
                  <input
                    type="text"
                    value={config.birthdayDate}
                    onChange={(e) =>
                      onUpdateConfig((prev) => ({ ...prev, birthdayDate: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-[#1C1917]/15 rounded-lg focus:outline-none focus:border-[#C83E4D]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[#57534E] mb-1">Age (Optional)</span>
                  <input
                    type="text"
                    value={config.turningAge}
                    onChange={(e) =>
                      onUpdateConfig((prev) => ({ ...prev, turningAge: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-[#1C1917]/15 rounded-lg focus:outline-none focus:border-[#C83E4D]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="block text-xs font-medium text-[#57534E] mb-1">Title</span>
                <input
                  type="text"
                  value={config.letterTitle}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({ ...prev, letterTitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-[#1C1917]/15 rounded-lg focus:outline-none focus:border-[#C83E4D]"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[#57534E] mb-1">Greeting</span>
                <input
                  type="text"
                  value={config.letterSalutation}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({ ...prev, letterSalutation: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-[#1C1917]/15 rounded-lg focus:outline-none focus:border-[#C83E4D]"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[#57534E] mb-1">Message</span>
                <textarea
                  rows={8}
                  value={config.letterBody}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({ ...prev, letterBody: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 text-sm leading-relaxed bg-white border border-[#1C1917]/15 rounded-lg focus:outline-none focus:border-[#C83E4D]"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[#57534E] mb-1">Sign-off</span>
                <input
                  type="text"
                  value={config.letterSignOff}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({ ...prev, letterSignOff: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-[#1C1917]/15 rounded-lg focus:outline-none focus:border-[#C83E4D]"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[#57534E] mb-1">
                  Optional Postscript (Hidden until tapped)
                </span>
                <textarea
                  rows={2}
                  value={config.secretWish}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({ ...prev, secretWish: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-[#1C1917]/15 rounded-lg focus:outline-none focus:border-[#C83E4D]"
                />
              </label>
            </div>
          )}

          {activeTab === 'photos' && (
            <div className="space-y-4">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleUploadPhotos}
                className="hidden"
              />
              <button
                type="button"
                disabled={Boolean(photoUploadStatus) || config.memories.length >= 20}
                onClick={() => photoInputRef.current?.click()}
                className="w-full py-3 px-4 rounded-xl border border-dashed border-[#C83E4D]/55 bg-[#C83E4D]/5 hover:bg-[#C83E4D]/10 text-[#C83E4D] font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <ImagePlus className="w-4 h-4" />
                {photoUploadStatus
                  ? photoUploadStatus
                  : config.memories.length >= 20
                    ? 'Maximum 20 photos reached'
                    : 'Add Background Photos'}
              </button>
              <p className="text-[11px] text-[#78716C] text-center -mt-2">
                Up to 20 photos — saved online so your friend sees them slide too.
              </p>

              {/* Honest online photo sync status + quick actions */}
              <div className="p-3 rounded-xl bg-white border border-[#1C1917]/10 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#1C1917]">
                    {photoSyncError
                      ? 'Could not save photos online'
                      : `${cloudPhotoCount} uploaded photo${cloudPhotoCount === 1 ? '' : 's'} saved online`}
                  </span>
                  {builtinCount > 0 && (
                    <span className="text-[11px] text-[#78716C]">
                      +{builtinCount} sample
                    </span>
                  )}
                </div>
                {photoSyncError && (
                  <p className="text-[11px] text-[#C83E4D] leading-snug">{photoSyncError}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  {(uploadedCount > cloudPhotoCount || Boolean(photoSyncError)) && (
                    <button
                      type="button"
                      disabled={Boolean(photoUploadStatus)}
                      onClick={() => {
                        void onSyncPhotosNow()
                          .then((msg) => flashNotice(msg))
                          .catch((err: unknown) => {
                            flashNotice(
                              err instanceof Error
                                ? err.message
                                : 'Could not sync photos online.'
                            );
                          });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#1C1917] text-white text-[11px] font-medium hover:bg-[#332E2B] cursor-pointer disabled:opacity-60"
                    >
                      Save Photos Online Now
                    </button>
                  )}
                  {builtinCount > 0 && uploadedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateConfig((prev) => ({
                          ...prev,
                          memories: prev.memories.filter(
                            (m) => !(BUILTIN_IDS.has(m.id) && !m.imageUrl.startsWith('data:'))
                          ),
                        }));
                        flashNotice('Removed sample photos — only your uploaded photos will slide!');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#1C1917]/15 bg-[#FCFBF8] text-[#1C1917] text-[11px] font-medium hover:bg-[#F3F1EC] cursor-pointer"
                    >
                      Remove sample photos
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                {config.memories.map((mem, idx) => (
                  <div
                    key={mem.id}
                    className="p-3 rounded-xl bg-white border border-[#1C1917]/10 flex items-center gap-3"
                  >
                    <div className="w-16 h-12 rounded-md overflow-hidden shrink-0 bg-[#F3F1EC]">
                      <SafeImage
                        src={mem.imageUrl}
                        alt={mem.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <input
                        type="text"
                        value={mem.title}
                        onChange={(e) =>
                          onUpdateConfig((prev) => ({
                            ...prev,
                            memories: prev.memories.map((m) =>
                              m.id === mem.id ? { ...m, title: e.target.value } : m
                            ),
                          }))
                        }
                        aria-label="Photo caption"
                        className="w-full text-xs font-medium text-[#1C1917] bg-transparent border-b border-transparent focus:border-[#C83E4D] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={mem.date}
                        onChange={(e) =>
                          onUpdateConfig((prev) => ({
                            ...prev,
                            memories: prev.memories.map((m) =>
                              m.id === mem.id ? { ...m, date: e.target.value } : m
                            ),
                          }))
                        }
                        placeholder="Date"
                        aria-label="Photo date"
                        className="w-full text-[11px] text-[#78716C] bg-transparent border-b border-transparent focus:border-[#C83E4D] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveMemory(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move up"
                        className="p-1.5 rounded text-[#78716C] hover:bg-[#F3F1EC] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveMemory(idx, 1)}
                        disabled={idx === config.memories.length - 1}
                        aria-label="Move down"
                        className="p-1.5 rounded text-[#78716C] hover:bg-[#F3F1EC] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMemory(mem.id)}
                        aria-label="Delete photo"
                        className="p-1.5 rounded text-[#C83E4D] hover:bg-[#C83E4D]/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#1C1917]/10">
                <p className="text-xs font-medium text-[#57534E] mb-2">Slide Duration</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { sec: 5, label: '5 sec' },
                    { sec: 7, label: '7 sec' },
                    { sec: 10, label: '10 sec' },
                  ].map((opt) => (
                    <button
                      key={opt.sec}
                      type="button"
                      onClick={() =>
                        onUpdateConfig((prev) => ({ ...prev, slideshowIntervalSec: opt.sec }))
                      }
                      className={`py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                        config.slideshowIntervalSec === opt.sec
                          ? 'bg-[#1C1917] text-white border-[#1C1917]'
                          : 'bg-white text-[#1C1917] border-[#1C1917]/15 hover:bg-[#F3F1EC]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'music' && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-medium text-[#57534E] mb-2">Background Song</p>
                <div className="space-y-2">
                  {SONG_PRESETS.map((song) => {
                    const active = config.selectedSongId === song.id;
                    return (
                      <button
                        key={song.id}
                        type="button"
                        onClick={() =>
                          onUpdateConfig((prev) => ({
                            ...prev,
                            selectedSongId: song.id as SongPresetId,
                          }))
                        }
                        className={`w-full p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-white border-[#C83E4D]'
                            : 'bg-white/70 border-[#1C1917]/10 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#1C1917]">{song.title}</span>
                          {active && <Check className="w-4 h-4 text-[#C83E4D] shrink-0" />}
                        </div>
                        <p className="text-[11px] text-[#78716C] mt-0.5">{song.subtitle}</p>
                      </button>
                    );
                  })}
                </div>

                <input
                  ref={songInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void onUploadCustomSong(file)
                        .then((msg) => flashNotice(msg))
                        .catch((err: unknown) => {
                          flashNotice(
                            err instanceof Error
                              ? err.message
                              : 'Could not upload audio file. Please try another MP3/M4A.'
                          );
                        });
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={Boolean(songUploadStatus)}
                  onClick={() => songInputRef.current?.click()}
                  className="mt-3 w-full py-2.5 px-4 rounded-xl border border-[#1C1917]/15 bg-white hover:bg-[#F3F1EC] text-xs font-medium text-[#1C1917] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Music className="w-3.5 h-3.5 text-[#C83E4D]" />
                  {songUploadStatus
                    ? songUploadStatus
                    : hasCustomAudio && config.customSongName
                      ? `Replace Song (${config.customSongName})`
                      : 'Upload Her Special Song (MP3 / Audio)'}
                </button>
                <p className="mt-1.5 text-[11px] text-[#78716C] text-center">
                  {cloudSongName
                    ? `Saved online: "${cloudSongName}" — ready for your friend to hear.`
                    : 'Up to 4.8 MB (MP3 or M4A) — saved online so your friend hears it too.'}
                </p>
              </div>

              <div className="pt-4 border-t border-[#1C1917]/10">
                <p className="text-xs font-medium text-[#57534E] mb-2">Background Mood</p>
                <div className="grid grid-cols-2 gap-2">
                  {ATMOSPHERE_OPTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        onUpdateConfig((prev) => ({ ...prev, animationTheme: item.id }))
                      }
                      className={`py-2 px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                        config.animationTheme === item.id
                          ? 'bg-[#1C1917] text-white border-[#1C1917]'
                          : 'bg-white text-[#1C1917] border-[#1C1917]/15 hover:bg-[#F3F1EC]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#1C1917]/10 space-y-2.5">
                <label className="block">
                  <span className="block text-[11px] font-medium text-[#57534E] mb-1">
                    Unique Link for {config.recipientName || 'This Friend'} (No Sign-In Needed)
                  </span>
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full px-3 py-2 text-xs bg-white border border-[#1C1917]/15 rounded-lg text-[#57534E]"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#C83E4D] hover:bg-[#AE303E] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedLink
                    ? 'Unique Link Copied'
                    : `Copy Link for ${config.recipientName || 'Her'}`}
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onReplayEnvelope();
                    }}
                    className="py-2.5 px-3 rounded-lg border border-[#1C1917]/15 bg-white hover:bg-[#F3F1EC] text-xs font-medium text-[#1C1917] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Replay Envelope
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onPreviewAsFriend();
                    }}
                    className="py-2.5 px-3 rounded-lg border border-[#1C1917]/15 bg-white hover:bg-[#F3F1EC] text-xs font-medium text-[#1C1917] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview Link
                  </button>
                </div>

                {!confirmingReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(true)}
                    className="pt-2 text-xs text-[#78716C] hover:text-[#C83E4D] cursor-pointer"
                  >
                    Reset to sample letter
                  </button>
                ) : (
                  <div className="pt-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#C83E4D] font-medium">
                      Replace this letter with sample text?
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmingReset(false)}
                        className="px-2.5 py-1 rounded-md border border-[#1C1917]/15 bg-white text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmingReset(false);
                          onResetDefaults();
                          flashNotice('Reset to sample birthday letter.');
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#C83E4D] hover:bg-[#AE303E] text-white font-medium cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Owner Account & Sign Out Footer */}
        {onSignOut && (
          <div className="px-6 py-4 border-t border-[#1C1917]/10 bg-white flex items-center justify-between gap-3">
            <span className="text-xs text-[#78716C] truncate">
              Owner · {ownerEmail || 'Signed in'}
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#1C1917] hover:bg-[#F3F1EC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
