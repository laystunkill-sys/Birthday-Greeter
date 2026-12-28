import React, { useEffect, useState } from 'react';
import { Volume2 } from 'lucide-react';

export type EnvelopePhase = 'arriving' | 'unsealing' | 'opening' | 'rising' | 'done';

interface EnvelopeIntroProps {
  recipientName: string;
  senderName: string;
  birthdayDate: string;
  letterSalutation: string;
  letterPreviewLine: string;
  onUnlockAudio: () => void;
  onComplete: () => void;
}

export const EnvelopeIntro: React.FC<EnvelopeIntroProps> = ({
  recipientName,
  senderName,
  birthdayDate,
  letterSalutation,
  letterPreviewLine,
  onUnlockAudio,
  onComplete,
}) => {
  const [phase, setPhase] = useState<EnvelopePhase>('arriving');

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      const quickTimer = window.setTimeout(() => {
        setPhase('done');
        onComplete();
      }, 900);
      return () => window.clearTimeout(quickTimer);
    }

    const t1 = window.setTimeout(() => setPhase('unsealing'), 1200);
    const t2 = window.setTimeout(() => setPhase('opening'), 1650);
    const t3 = window.setTimeout(() => setPhase('rising'), 2250);
    const t4 = window.setTimeout(() => {
      setPhase('done');
      onComplete();
    }, 3250);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [onComplete]);

  const isSealBroken = phase === 'unsealing' || phase === 'opening' || phase === 'rising' || phase === 'done';
  const isFlapOpen = phase === 'opening' || phase === 'rising' || phase === 'done';
  const isLetterRising = phase === 'rising' || phase === 'done';
  const isExiting = phase === 'rising' || phase === 'done';

  const handleInteraction = () => {
    onUnlockAudio();
    if (phase === 'arriving' || phase === 'unsealing') {
      setPhase('opening');
      window.setTimeout(() => setPhase('rising'), 500);
      window.setTimeout(() => {
        setPhase('done');
        onComplete();
      }, 1350);
    }
  };

  const initial = (recipientName?.trim()?.[0] || senderName?.trim()?.[0] || 'B').toUpperCase();

  return (
    <div
      className={`fixed inset-0 z-30 flex flex-col items-center justify-center px-6 select-none transition-opacity duration-700 ${
        phase === 'done' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      onClick={handleInteraction}
      role="button"
      tabIndex={0}
      aria-label={`Opening birthday letter for ${recipientName}. Tap anywhere to enable music.`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleInteraction();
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
        className={`perspective-envelope w-full max-w-[380px] sm:max-w-[440px] transition-all duration-700 ease-out ${
          phase === 'arriving' ? 'animate-envelope-arrive' : ''
        } ${isExiting ? 'translate-y-12 scale-95 opacity-0' : ''}`}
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
            className={`absolute left-1/2 top-[53%] z-40 w-14 h-14 rounded-full flex items-center justify-center shadow-[0_8px_22px_rgba(140,34,47,0.45)] border border-[#8E2532]/60 ${
              isSealBroken ? 'animate-seal-release' : '-translate-x-1/2 -translate-y-1/2'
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

      {/* Subtle tap hint for browser audio unlock */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onUnlockAudio();
        }}
        className={`mt-9 inline-flex items-center gap-2 text-xs text-[#FAF9F6]/75 hover:text-[#FAF9F6] transition-opacity duration-500 cursor-pointer ${
          isExiting ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <Volume2 className="w-3.5 h-3.5" />
        <span>Opening automatically · Tap anywhere for music</span>
      </button>
    </div>
  );
};
