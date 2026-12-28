import React from 'react';
import {
  CakeSlice,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MemorySlide, SONG_PRESETS, SongPresetId } from '../types/birthday';

interface SimpleControlsBarProps {
  selectedSongId: SongPresetId;
  customSongName: string;
  isAudioPlaying: boolean;
  isAudioBlocked?: boolean;
  isMuted: boolean;
  onToggleAudio: () => void;
  onToggleMute: () => void;
  activeSlideIndex: number;
  memories: MemorySlide[];
  isSlideshowPlaying: boolean;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onToggleSlideshow: () => void;
  isLetterHidden: boolean;
  onToggleHideLetter: () => void;
  onReplayEnvelope: () => void;
  onOpenCake: () => void;
}

export const SimpleControlsBar: React.FC<SimpleControlsBarProps> = ({
  selectedSongId,
  customSongName,
  isAudioPlaying,
  isAudioBlocked = false,
  isMuted,
  onToggleAudio,
  onToggleMute,
  activeSlideIndex,
  memories,
  isSlideshowPlaying,
  onPrevSlide,
  onNextSlide,
  onToggleSlideshow,
  isLetterHidden,
  onToggleHideLetter,
  onReplayEnvelope,
  onOpenCake,
}) => {
  const preset = SONG_PRESETS.find((s) => s.id === selectedSongId);
  const trackName =
    selectedSongId === 'custom' && customSongName
      ? customSongName
      : preset?.title ?? SONG_PRESETS[0].title;

  const safeIdx = memories.length > 0 ? activeSlideIndex % memories.length : 0;
  const currentMemory = memories[safeIdx];

  return (
    <div className="fixed bottom-4 inset-x-4 z-30 flex flex-col items-center gap-2 pointer-events-none">
      {/* Quiet photo caption floating lightly above bar when admiring photos */}
      {currentMemory && (
        <p
          className={`text-xs text-[#FAF9F6]/80 drop-shadow-sm transition-opacity duration-500 text-center max-w-md truncate ${
            isLetterHidden ? 'opacity-100' : 'opacity-65 hidden sm:block'
          }`}
        >
          <span>{currentMemory.title}</span>
          {currentMemory.date && (
            <>
              <span aria-hidden="true"> · </span>
              <span>{currentMemory.date}</span>
            </>
          )}
        </p>
      )}

      {/* Single Minimal Frosted Bar */}
      <div
        role="region"
        aria-label="Music and slideshow controls"
        className="pointer-events-auto flex items-center gap-1.5 sm:gap-3 px-2.5 sm:px-3.5 py-2 rounded-full bg-[#161412]/72 backdrop-blur-md border border-white/12 text-[#FAF9F6] shadow-[0_12px_36px_rgba(0,0,0,0.4)] max-w-full"
      >
        {/* Music Play/Pause */}
        <button
          type="button"
          onClick={onToggleAudio}
          aria-label={isAudioPlaying ? 'Pause song' : 'Play song'}
          className={`inline-flex items-center justify-center gap-1.5 h-9 rounded-full bg-[#C83E4D] hover:bg-[#AE303E] text-white transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
            isAudioBlocked && !isAudioPlaying ? 'px-3 md:px-0 md:w-9' : 'w-9'
          }`}
        >
          {isAudioPlaying ? (
            <Pause className="w-3.5 h-3.5" />
          ) : (
            <Play className="w-3.5 h-3.5 ml-0.5" />
          )}
          {isAudioBlocked && !isAudioPlaying && (
            <span className="text-[11px] font-medium whitespace-nowrap md:hidden">Play</span>
          )}
        </button>

        {/* Track Title (truncated gracefully) */}
        <button
          type="button"
          onClick={onToggleAudio}
          className="hidden md:flex flex-col text-left min-w-0 max-w-[165px] cursor-pointer"
        >
          <span className="text-[11px] font-medium text-white truncate leading-tight">
            {trackName}
          </span>
          <span className="text-[10px] text-white/60 leading-tight mt-0.5">
            {isAudioPlaying ? 'Playing song' : 'Tap to play song'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? 'Unmute song' : 'Mute song'}
          className="inline-flex items-center justify-center w-8 h-8 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <span className="w-px h-5 bg-white/15 shrink-0" aria-hidden="true" />

        {/* Slideshow Navigation */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onPrevSlide}
            aria-label="Previous background photo"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleSlideshow}
            aria-label={isSlideshowPlaying ? 'Pause slideshow' : 'Resume slideshow'}
            className="px-2 h-8 rounded-full text-[11px] font-medium text-white/85 hover:text-white hover:bg-white/10 transition-colors tabular-nums cursor-pointer whitespace-nowrap"
          >
            {String(safeIdx + 1).padStart(2, '0')} / {String(Math.max(1, memories.length)).padStart(2, '0')}
          </button>

          <button
            type="button"
            onClick={onNextSlide}
            aria-label="Next background photo"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <span className="w-px h-5 bg-white/15 shrink-0" aria-hidden="true" />

        {/* Open Birthday Cake & Blow Out Candles */}
        <button
          type="button"
          onClick={onOpenCake}
          aria-label="Open birthday cake"
          title="Birthday cake"
          className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-8 rounded-full bg-white/12 hover:bg-[#C83E4D] text-white text-xs font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <CakeSlice className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Cake</span>
        </button>

        {/* Hide/Show Letter to admire background photos */}
        <button
          type="button"
          onClick={onToggleHideLetter}
          aria-label={isLetterHidden ? 'Show letter' : 'View background photos'}
          title={isLetterHidden ? 'Show letter' : 'View background photos'}
          className="inline-flex items-center justify-center w-8 h-8 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
        >
          {isLetterHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>

        {/* Replay Arriving Envelope */}
        <button
          type="button"
          onClick={onReplayEnvelope}
          aria-label="Replay envelope opening"
          title="Replay envelope"
          className="inline-flex items-center justify-center w-8 h-8 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
