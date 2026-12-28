import React, { useEffect } from 'react';
import { MemorySlide } from '../types/birthday';
import { SafeImage } from './SafeImage';

interface BackdropSlideshowProps {
  memories: MemorySlide[];
  activeIndex: number;
  onChangeIndex: (index: number) => void;
  isPlaying: boolean;
  intervalSec: number;
  isLetterOpen: boolean;
}

export const BackdropSlideshow: React.FC<BackdropSlideshowProps> = ({
  memories,
  activeIndex,
  onChangeIndex,
  isPlaying,
  intervalSec,
  isLetterOpen,
}) => {
  const safeIndex = memories.length > 0 ? activeIndex % memories.length : 0;

  useEffect(() => {
    if (!isPlaying || memories.length <= 1) return;
    const timer = window.setInterval(() => {
      onChangeIndex((safeIndex + 1) % memories.length);
    }, Math.max(3000, intervalSec * 1000));
    return () => window.clearInterval(timer);
  }, [isPlaying, memories.length, intervalSec, safeIndex, onChangeIndex]);

  return (
    <div aria-hidden="true" className="fixed inset-0 z-0 overflow-hidden bg-[#181512]">
      {memories.map((slide, idx) => {
        const isActive = idx === safeIndex;
        return (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-opacity duration-[1600ms] ease-in-out ${
              isActive ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div
              key={`${slide.id}-${isActive ? 'zoom' : 'rest'}`}
              className={`w-full h-full ${isActive && isPlaying ? 'animate-backdrop-zoom' : ''}`}
            >
              <SafeImage
                src={slide.imageUrl}
                alt={slide.title}
                fallbackTitle={slide.title}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        );
      })}

      {/* Warm cinematic scrim so the cream stationery letter always glows with effortless readability */}
      <div
        className={`absolute inset-0 transition-colors duration-1000 ${
          isLetterOpen
            ? 'bg-gradient-to-b from-[#141210]/45 via-[#141210]/38 to-[#141210]/68'
            : 'bg-gradient-to-b from-[#141210]/55 via-[#141210]/48 to-[#141210]/70'
        }`}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 25%, rgba(16, 13, 11, 0.55) 100%)',
        }}
      />
    </div>
  );
};
