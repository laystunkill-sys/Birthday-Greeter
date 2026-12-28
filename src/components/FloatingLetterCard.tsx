import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { BirthdayConfig } from '../types/birthday';

interface FloatingLetterCardProps {
  config: BirthdayConfig;
  isVisible: boolean;
  onRevealWish: () => void;
  onOpenCake: () => void;
}

export const FloatingLetterCard: React.FC<FloatingLetterCardProps> = ({
  config,
  isVisible,
  onRevealWish,
  onOpenCake,
}) => {
  const [showPostscript, setShowPostscript] = useState(false);

  if (!isVisible) return null;

  const paragraphs = config.letterBody
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const handleTogglePostscript = () => {
    if (!showPostscript) {
      setShowPostscript(true);
      onRevealWish();
    } else {
      setShowPostscript(false);
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center px-4 sm:px-6 pt-14 pb-24 pointer-events-none">
      <article
        className="pointer-events-auto relative w-full max-w-[600px] max-h-full flex flex-col rounded-xl bg-[#FCFBF8]/92 backdrop-blur-md text-[#1C1917] shadow-[0_36px_90px_-20px_rgba(0,0,0,0.58)] border border-[#1C1917]/10 animate-letter-reveal"
        aria-label={`Birthday letter for ${config.recipientName}`}
      >
        {/* Subtle inner stationery hairline frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 sm:inset-3 rounded-lg border border-[#1C1917]/[0.07]"
        />

        <div className="relative overflow-y-auto letter-scroll px-7 py-9 sm:px-12 sm:py-12">
          {/* Quiet Header Metadata */}
          <p className="text-xs text-[#78716C] mb-3">
            <span>{config.birthdayDate}</span>
            {config.turningAge && (
              <>
                <span aria-hidden="true"> · </span>
                <span>Celebrating {config.turningAge}</span>
              </>
            )}
            <span aria-hidden="true"> · </span>
            <span>From {config.senderName}</span>
          </p>

          {/* Expressive Title */}
          <h1 className="font-display text-3xl sm:text-[2.2rem] font-semibold tracking-tight leading-[1.12] text-[#1C1917] text-balance">
            {config.letterTitle || `Happy Birthday, ${config.recipientName}`}
          </h1>

          {/* Thin hairline rule */}
          <div className="w-12 h-px bg-[#C83E4D]/65 my-6" aria-hidden="true" />

          {/* Salutation & Body Prose */}
          <div className="space-y-4 text-[15px] sm:text-[15.5px] leading-[1.82] text-[#292524]">
            <p className="font-display italic text-xl text-[#1C1917]">{config.letterSalutation}</p>

            {paragraphs.map((paragraph, idx) => (
              <p key={idx} className="whitespace-pre-line">
                {paragraph}
              </p>
            ))}

            {/* Signature */}
            <div className="pt-5">
              <p className="text-sm text-[#78716C]">{config.letterSignOff}</p>
              <p className="font-display italic text-2xl sm:text-[1.75rem] text-[#1C1917] mt-1">
                {config.senderName}
              </p>
            </div>
          </div>

          {/* Quiet P.S. Reveal & Birthday Cake Action */}
          <div className="mt-8 pt-6 border-t border-[#1C1917]/10 flex flex-wrap items-center justify-between gap-4">
            {config.secretWish.trim() && !showPostscript && (
              <button
                type="button"
                onClick={handleTogglePostscript}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#78716C] hover:text-[#1C1917] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#C83E4D]" />
                <span>Read Postscript</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCake}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#C83E4D] hover:bg-[#AE303E] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Blow Out Birthday Cake</span>
            </button>
          </div>

          {showPostscript && config.secretWish.trim() && (
            <div className="mt-5 pt-4 border-t border-[#1C1917]/8 animate-gentle-fade">
              <p className="text-xs font-medium text-[#C83E4D] mb-1.5">Postscript</p>
              <p className="font-display italic text-[15px] leading-relaxed text-[#1C1917]">
                {config.secretWish}
              </p>
            </div>
          )}
        </div>
      </article>
    </div>
  );
};
