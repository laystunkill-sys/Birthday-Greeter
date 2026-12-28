import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';

export type EnvelopePhase = 'arriving' | 'ready' | 'unsealing' | 'opening' | 'rising' | 'done';

interface EnvelopeIntroProps {
  recipientName: string;
  senderName: string;
  birthdayDate: string;
  letterSalutation: string;
  letterPreviewLine: string;
  isAudioPlaying: boolean;
  onUnlockAudio: () => void;
  onComplete: () => void;
}

export const EnvelopeIntro: React.FC<EnvelopeIntroProps> = ({
  recipientName,
  senderName,
  birthdayDate,
  letterSalutation,
  letterPreviewLine,
  isAudioPlaying,
  onUnlockAudio,
  onComplete,
}) => {
  const [phase, setPhase] = useState<EnvelopePhase>('arriving');
  const timersRef = useRef<number[]>([]);
  const startedOpenRef = useRef(false);
  const audioPlayingRef = useRef(isAudioPlaying);

  useEffect(() => {
    audioPlayingRef.current = isAudioPlaying;
  }, [isAudioPlaying]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const runOpenSequence = useCallback(
    (quick = false) => {
      if (startedOpenRef.current) return;
      startedOpenRef.current = true;
      clearTimers();

      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReduced) {
        setPhase('done');
        onComplete();
        return;
      }

      setPhase('unsealing');
      const t1 = window.setTimeout(() => setPhase('opening'), quick ? 320 : 450);
      const t2 = window.setTimeout(() => setPhase('rising'), quick ? 850 : 1050);
      const t3 = window.setTimeout(() => {
        setPhase('done');
        onComplete();
      }, quick ? 1700 : 1950);
      timersRef.current.push(t1, t2, t3);
    },
    [clearTimers, onComplete]
  );

  // Arrival glide — if music is already playing (autoplay allowed or Replay), open automatically;
  // otherwise pause on the gently floating sealed envelope so one tap starts music & opens the seal.
  useEffect(() => {
    const arriveTimer = window.setTimeout(() => {
      if (audioPlayingRef.current) {
        runOpenSequence(false);
      } else {
        setPhase('ready');
      }
    }, 1150);
    timersRef.current.push(arriveTimer);

    return () => {
      clearTimers();
    };
  }, [clearTimers, runOpenSequence]);

  // If browser autoplay succeeds right after the envelope settles, auto-open right away
  useEffect(() => {
    if (phase === 'ready' && isAudioPlaying) {
      runOpenSequence(false);
    }
  }, [isAudioPlaying, phase, runOpenSequence]);

  const handleOpenWithMusic = useCallback(() => {
    // Synchronously start/unlock audio inside the direct user tap gesture
    onUnlockAudio();
    runOpenSequence(true);
  }, [onUnlockAudio, runOpenSequence]);

  const handleOpenSilently = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      runOpenSequence(true);
    },
    [runOpenSequence]
  );

  const isSealBroken =
    phase === 'unsealing' || phase === 'opening' || phase === 'rising' || phase === 'done';
  const isFlapOpen = phase === 'opening' || phase === 'rising' || phase === 'done';
  const isLetterRising = phase === 'rising' || phase === 'done';
  const isExiting = phase === 'rising' || phase === 'done';
  const isWaitingForTap = phase === 'ready';

  const initial = (recipientName?.trim()?.[0] || senderName?.trim()?.[0] || 'B').toUpperCase();

  return (
    <div
      className={`fixed inset-0 z-30 flex flex-col items-center justify-center px-6 select-none transition-opacity duration-700 ${
        phase === 'done' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      onClick={handleOpenWithMusic}
      role="button"
      tabIndex={0}
      aria-label={`Birthday letter for ${recipientName}. Tap to open with music.`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpenWithMusic();
        }
      }}
    >
      {/* Arrival caption */}
      <p
        className={`mb-8 text-xs tracking-wide text-[#FAF9F6]/85 transition-opacity duration-500 ${
          isExiting ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <span>A birthday letter for {recipientName || 'you'}</span>
        {birthdayDate && (
          <>
            <span aria-hidden="true"> · </span>
            <span>{birthdayDate}</span>
          </>
        )}
      </p>

      {/* Tactile 3D Envelope Stage */}
      <div
        className={`perspective-envelope w-full max-w-[380px] sm:max-w-[440px] transition-all duration-700 ease-out cursor-pointer ${
          phase === 'arriving' ? 'animate-envelope-arrive' : ''
        } ${isWaitingForTap ? 'animate-subtle-float' : ''} ${
          isExiting ? 'translate-y-12 scale-95 opacity-0' : ''
        }`}
      >
        <div className="relative w-full aspect-[1.52/1] preserve-3d">
          {/* Envelope Back Interior */}
          <div className="absolute inset-0 rounded-md bg-[#EAE2D3] shadow-[0_32px_70px_-18px_rgba(0,0,0,0.65)] border border-[#141413]/10 overflow-hidden" />

          {/* Rising Inner Letter Sheet */}
          <div
            className="absolute inset-x-[6%] top-[6%] bottom-[8%] rounded-sm bg-[#FCFBF8] border border-[#141413]/10 shadow-md p-6 flex flex-col justify-between transition-transform duration-1000 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              transform: isLetterRising
                ? 'translate3d(0, -68%, 0)'
                : isFlapOpen
                  ? 'translate3d(0, -24%, 0)'
                  : 'translate3d(0, 6%, 0)',
              zIndex: isLetterRising ? 22 : 12,
            }}
          >
            <div>
              <p className="font-display italic text-lg text-[#181614]">{letterSalutation}</p>
              <p className="mt-2 text-xs text-[#57534E] leading-relaxed line-clamp-3">
                {letterPreviewLine}
              </p>
            </div>
            <p className="text-[11px] text-[#A8A29E]">With love, {senderName}</p>
          </div>

          {/* Envelope Left & Right Side Flaps (Front Pocket) */}
          <div
            className="absolute inset-0 pointer-events-none z-20"
            style={{
              clipPath: 'polygon(0 0, 50% 54%, 0 100%)',
              background: 'linear-gradient(135deg, #F5F0E6 0%, #E8DFCE 100%)',
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none z-20"
            style={{
              clipPath: 'polygon(100% 0, 50% 54%, 100% 100%)',
              background: 'linear-gradient(225deg, #F5F0E6 0%, #E5DBC8 100%)',
            }}
          />

          {/* Envelope Bottom Flap */}
          <div
            className="absolute inset-0 pointer-events-none z-20 rounded-b-md"
            style={{
              clipPath: 'polygon(0 100%, 50% 48%, 100% 100%)',
              background: 'linear-gradient(0deg, #EFE8DA 0%, #FAF6EE 100%)',
              filter: 'drop-shadow(0 -1px 2px rgba(24,22,20,0.08))',
            }}
          />

          {/* Crisp Envelope Front Label (Recipient & Sender) */}
          <div
            className={`absolute inset-x-0 bottom-[16%] z-20 text-center px-6 transition-opacity duration-300 ${
              isFlapOpen ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <p className="font-display italic text-xl sm:text-2xl text-[#181614]/90 tracking-tight">
              For {recipientName || 'My Friend'}
            </p>
            <p className="mt-1 text-[11px] text-[#78716C]">From {senderName}</p>
          </div>

          {/* Top Triangular Flap (3D Hinged Fold) */}
          <div
            className="absolute inset-x-0 top-0 h-[56%] origin-top transition-transform duration-700 ease-[cubic-bezier(0.32,0.72,0.2,1)]"
            style={{
              transform: isFlapOpen ? 'rotateX(180deg)' : 'rotateX(0deg)',
              zIndex: isFlapOpen ? 10 : 30,
              transformStyle: 'preserve-3d',
            }}
          >
            <div
              className="absolute inset-0 rounded-t-md"
              style={{
                clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
                background: 'linear-gradient(180deg, #FAF6EE 0%, #EFE6D5 100%)',
                filter: 'drop-shadow(0 6px 8px rgba(24,22,20,0.14))',
              }}
            />
          </div>

          {/* Cinnabar Wax Seal centered at the flap apex */}
          <div
            className={`absolute left-1/2 top-[53%] z-40 w-14 h-14 rounded-full flex items-center justify-center shadow-[0_8px_22px_rgba(140,34,47,0.45)] border border-[#8E2532]/60 transition-transform duration-300 ${
              isSealBroken
                ? 'animate-seal-release'
                : '-translate-x-1/2 -translate-y-1/2 hover:scale-105'
            }`}
            style={{
              background:
                'radial-gradient(circle at 35% 30%, #DC5664 0%, #B93544 58%, #8E2430 100%)',
            }}
          >
            <div className="w-10 h-10 rounded-full border border-[#FAF6EE]/30 flex items-center justify-center">
              <span className="font-display italic font-semibold text-lg text-[#FAF6EE] leading-none">
                {initial}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Action CTA: starts audio synchronously inside the single opening tap */}
      <div
        className={`mt-9 flex flex-col items-center gap-3 transition-opacity duration-500 ${
          isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleOpenWithMusic();
          }}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#C83E4D] hover:bg-[#AE303E] text-white text-sm font-medium shadow-[0_10px_28px_rgba(200,62,77,0.4)] transition-all cursor-pointer"
        >
          <Volume2 className="w-4 h-4" />
          <span>{isWaitingForTap ? 'Tap to Open with Music' : 'Open with Music'}</span>
        </button>

        {isWaitingForTap && (
          <button
            type="button"
            onClick={handleOpenSilently}
            className="text-xs text-[#FAF9F6]/65 hover:text-[#FAF9F6] transition-colors cursor-pointer"
          >
            Open without sound
          </button>
        )}
      </div>
    </div>
  );
};
