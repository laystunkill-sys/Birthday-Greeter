import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Mic, MicOff, RotateCcw, Sparkles, X } from 'lucide-react';

interface CakeBlowModalProps {
  isOpen: boolean;
  recipientName: string;
  secretWish: string;
  onClose: () => void;
  onAllCandlesBlown: () => void;
}

const CANDLE_COUNT = 5;
const CANDLE_X_POSITIONS = [104, 132, 160, 188, 216];

type MicStatus = 'idle' | 'starting' | 'listening' | 'denied' | 'unsupported';

export const CakeBlowModal: React.FC<CakeBlowModalProps> = ({
  isOpen,
  recipientName,
  secretWish,
  onClose,
  onAllCandlesBlown,
}) => {
  const [litCandles, setLitCandles] = useState<boolean[]>(() =>
    Array.from({ length: CANDLE_COUNT }, () => true)
  );
  const [smokedCandles, setSmokedCandles] = useState<boolean[]>(() =>
    Array.from({ length: CANDLE_COUNT }, () => false)
  );
  const [micStatus, setMicStatus] = useState<MicStatus>('idle');
  const [breathLevel, setBreathLevel] = useState(0); // 0..1 normalized visual intensity
  const [wishMade, setWishMade] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const litRef = useRef<boolean[]>(litCandles);
  const blowProgressRef = useRef(0);
  const baselineRef = useRef(0.04);
  const calibratedFramesRef = useRef(0);
  const lastExtinguishRef = useRef(0);
  const wishCelebratedRef = useRef(false);

  useEffect(() => {
    litRef.current = litCandles;
  }, [litCandles]);

  const stopMicrophone = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setBreathLevel(0);
    blowProgressRef.current = 0;
  }, []);

  const extinguishCandleByIndex = useCallback(
    (index: number) => {
      if (!litRef.current[index]) return;
      const next = [...litRef.current];
      next[index] = false;
      litRef.current = next;

      setLitCandles(next);
      setSmokedCandles((prev) => {
        const smokeNext = [...prev];
        smokeNext[index] = true;
        return smokeNext;
      });

      if (next.every((c) => !c) && !wishCelebratedRef.current) {
        wishCelebratedRef.current = true;
        setWishMade(true);
        stopMicrophone();
        setMicStatus('idle');
        onAllCandlesBlown();
      }
    },
    [onAllCandlesBlown, stopMicrophone]
  );

  const extinguishOneRandomCandle = useCallback(() => {
    const currentlyLit = litRef.current
      .map((isLit, idx) => (isLit ? idx : -1))
      .filter((idx) => idx !== -1);

    if (currentlyLit.length === 0) return;

    const pick = currentlyLit[Math.floor(Math.random() * currentlyLit.length)];
    extinguishCandleByIndex(pick);
  }, [extinguishCandleByIndex]);

  const extinguishCandleAt = (index: number) => {
    extinguishCandleByIndex(index);
  };

  const blowOutAll = () => {
    if (litRef.current.every((c) => !c)) return;
    const allOut = Array.from({ length: CANDLE_COUNT }, () => false);
    litRef.current = allOut;
    setLitCandles(allOut);
    setSmokedCandles(Array.from({ length: CANDLE_COUNT }, () => true));
    if (!wishCelebratedRef.current) {
      wishCelebratedRef.current = true;
      setWishMade(true);
      stopMicrophone();
      setMicStatus('idle');
      onAllCandlesBlown();
    }
  };

  const startMicrophone = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicStatus('unsupported');
      return;
    }

    stopMicrophone();
    setMicStatus('starting');
    baselineRef.current = 0.04;
    calibratedFramesRef.current = 0;
    blowProgressRef.current = 0;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.65;
      source.connect(analyser);

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Uint8Array(analyser.fftSize);
      setMicStatus('listening');

      const sample = () => {
        if (!streamRef.current) return;

        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);

        // Compute low-to-mid broadband air-rush energy (typical breath on phone mic)
        const binStart = 2;
        const binEnd = Math.min(freqData.length, 46);
        let freqSum = 0;
        for (let i = binStart; i < binEnd; i += 1) {
          freqSum += freqData[i];
        }
        const avgFreq = freqSum / ((binEnd - binStart) * 255);

        // Compute RMS from time domain for crisp sensitivity
        let sqSum = 0;
        for (let i = 0; i < timeData.length; i += 1) {
          const v = (timeData[i] - 128) / 128;
          sqSum += v * v;
        }
        const rms = Math.sqrt(sqSum / timeData.length);
        const energy = avgFreq * 0.68 + rms * 0.9;

        // Quiet baseline calibration over the first ~20 frames (~350ms)
        if (calibratedFramesRef.current < 20) {
          baselineRef.current = Math.max(0.03, baselineRef.current * 0.8 + energy * 0.2);
          calibratedFramesRef.current += 1;
        } else if (energy < baselineRef.current * 1.4) {
          // Very slow drift tracking while quiet
          baselineRef.current = Math.max(0.028, baselineRef.current * 0.992 + energy * 0.008);
        }

        // Dynamic blow threshold suited for both close phone blowing & laptop mics
        const threshold = Math.max(0.11, baselineRef.current * 2.15);
        const normalized = Math.max(0, Math.min(1, (energy - baselineRef.current * 0.9) / (threshold * 1.65)));
        setBreathLevel(normalized);

        if (energy > threshold) {
          blowProgressRef.current += 1;
          const now = performance.now();
          // Sustain blow for ~8 frames (~130ms), then extinguish candles rapidly while blowing
          if (blowProgressRef.current >= 7 && now - lastExtinguishRef.current > 210) {
            lastExtinguishRef.current = now;
            extinguishOneRandomCandle();
            // Strong gust blows out an extra candle immediately for delight
            if (normalized > 0.78 && litRef.current.filter(Boolean).length > 1) {
              window.setTimeout(() => extinguishOneRandomCandle(), 110);
            }
          }
        } else {
          blowProgressRef.current = Math.max(0, blowProgressRef.current - 1.5);
        }

        rafRef.current = window.requestAnimationFrame(sample);
      };

      rafRef.current = window.requestAnimationFrame(sample);
    } catch {
      setMicStatus('denied');
      stopMicrophone();
    }
  }, [extinguishOneRandomCandle, stopMicrophone]);

  // Reset candles when modal opens; stop mic cleanly when closed or unmounted
  useEffect(() => {
    if (isOpen) {
      const fresh = Array.from({ length: CANDLE_COUNT }, () => true);
      setLitCandles(fresh);
      litRef.current = fresh;
      setSmokedCandles(Array.from({ length: CANDLE_COUNT }, () => false));
      setWishMade(false);
      wishCelebratedRef.current = false;
      setMicStatus('idle');
    } else {
      stopMicrophone();
      setMicStatus('idle');
    }
    return () => {
      stopMicrophone();
    };
  }, [isOpen, stopMicrophone]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleRelight = () => {
    const fresh = Array.from({ length: CANDLE_COUNT }, () => true);
    setLitCandles(fresh);
    litRef.current = fresh;
    setSmokedCandles(Array.from({ length: CANDLE_COUNT }, () => false));
    setWishMade(false);
    wishCelebratedRef.current = false;
  };

  if (!isOpen) return null;

  const litCount = litCandles.filter(Boolean).length;
  const glowOpacity = (litCount / CANDLE_COUNT) * 0.42;
  const flameLeanDeg = breathLevel * 28; // Flames visibly bend in the breeze when she blows!
  const flameScaleY = Math.max(0.45, 1 - breathLevel * 0.42);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Birthday Cake — Blow out the candles"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-[#12100E]/72 backdrop-blur-md animate-gentle-fade"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[460px] rounded-2xl bg-[#1F1B17]/94 text-[#FAF9F6] border border-white/12 shadow-[0_32px_90px_rgba(0,0,0,0.65)] p-7 sm:p-9 text-center overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Warm Ambient Candlelight Halo behind cake */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 w-[320px] h-[240px] rounded-full transition-opacity duration-500"
          style={{
            background:
              'radial-gradient(circle, rgba(242, 183, 75, 0.55) 0%, rgba(200, 62, 77, 0.16) 45%, transparent 72%)',
            opacity: glowOpacity,
          }}
        />

        {/* Top Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close cake view"
          className="absolute top-4 right-4 inline-flex items-center justify-center w-9 h-9 rounded-full text-white/65 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Quiet Header */}
        <div className="relative">
          <p className="text-xs text-[#FAF9F6]/65 mb-2">
            {wishMade ? (
              <span>Wish Made</span>
            ) : (
              <span>
                {litCount} of {CANDLE_COUNT} Candles Lit
              </span>
            )}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white text-balance">
            {wishMade
              ? `Happy Birthday, ${recipientName || 'Friend'}`
              : 'Make a Wish & Blow'}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#FAF9F6]/72 leading-relaxed max-w-xs mx-auto">
            {wishMade
              ? 'Every candle is out — may everything you wished for find its way to you.'
              : micStatus === 'listening'
                ? 'Blow gently toward your phone microphone to put out the flames.'
                : 'Tap the microphone button below, then blow toward your phone — or tap any flame.'}
          </p>
        </div>

        {/* Hand-crafted Interactive SVG Birthday Cake */}
        <div className="relative my-5 flex items-center justify-center">
          <svg
            viewBox="0 0 320 220"
            className="w-full max-w-[300px] h-auto select-none"
            role="group"
            aria-label="Birthday cake with five candles"
          >
            {/* Soft contact shadow */}
            <ellipse cx="160" cy="198" rx="112" ry="12" fill="#000000" fillOpacity="0.4" />

            {/* Ceramic Plate */}
            <path
              d="M52 186 Q160 202 268 186 L258 194 Q160 209 62 194 Z"
              fill="#F3EFE8"
              stroke="#FFFFFF"
              strokeOpacity="0.4"
              strokeWidth="1"
            />

            {/* Cake Body */}
            <rect
              x="78"
              y="118"
              width="164"
              height="68"
              rx="14"
              fill="#F7F3EA"
              stroke="#E6DEC8"
              strokeWidth="1.2"
            />

            {/* Berry Cream Stripe */}
            <rect x="79" y="149" width="162" height="10" fill="#C83E4D" fillOpacity="0.28" />

            {/* Whipped Frosting Crown */}
            <path
              d="M78 128 C78 116 94 112 160 112 C226 112 242 116 242 128 L242 135 C234 143 222 143 215 135 C207 143 195 143 187 135 C179 143 167 143 160 135 C152 143 140 143 133 135 C125 143 113 143 105 135 C97 143 86 143 78 135 Z"
              fill="#FFFFFF"
            />

            {/* Berries */}
            <circle cx="96" cy="114" r="5" fill="#C83E4D" />
            <circle cx="146" cy="111" r="4.5" fill="#2E2627" />
            <circle cx="174" cy="111" r="4.5" fill="#C83E4D" />
            <circle cx="224" cy="114" r="5" fill="#2E2627" />

            {/* 5 Interactive Beeswax Candles */}
            {CANDLE_X_POSITIONS.map((cx, idx) => {
              const isLit = litCandles[idx];
              const hasSmoke = smokedCandles[idx] && !isLit;
              const candleHeight = idx === 2 ? 50 : idx === 1 || idx === 3 ? 44 : 38;
              const topY = 112 - candleHeight;

              return (
                <g
                  key={cx}
                  onClick={() => extinguishCandleAt(idx)}
                  role="button"
                  tabIndex={0}
                  aria-label={isLit ? `Blow out candle ${idx + 1}` : `Candle ${idx + 1} blown out`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      extinguishCandleAt(idx);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  {/* Generous invisible hit box */}
                  <rect
                    x={cx - 13}
                    y={topY - 38}
                    width="26"
                    height={candleHeight + 40}
                    fill="transparent"
                  />

                  {/* Candle Wax */}
                  <rect
                    x={cx - 4.5}
                    y={topY}
                    width="9"
                    height={candleHeight}
                    rx="3"
                    fill={idx % 2 === 0 ? '#E8C57B' : '#DF9A8B'}
                  />

                  {/* Wick */}
                  <line
                    x1={cx}
                    y1={topY}
                    x2={cx}
                    y2={topY - 7}
                    stroke="#1C1917"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />

                  {/* Reactive Flame */}
                  {isLit && (
                    <g
                      style={{
                        transformOrigin: `${cx}px ${topY - 7}px`,
                        transform: `rotate(${flameLeanDeg}deg) scaleY(${flameScaleY})`,
                        transition: 'transform 80ms linear',
                      }}
                    >
                      <g
                        className="animate-flame"
                        style={{
                          transformOrigin: `${cx}px ${topY - 7}px`,
                          animationDelay: `${idx * 0.22}s`,
                        }}
                      >
                        <circle cx={cx} cy={topY - 17} r="15" fill="#F4B942" fillOpacity="0.28" />
                        <path
                          d={`M${cx} ${topY - 29} C${cx + 7.5} ${topY - 19} ${cx + 6.5} ${topY - 9} ${cx} ${topY - 7} C${cx - 6.5} ${topY - 9} ${cx - 7.5} ${topY - 19} ${cx} ${topY - 29} Z`}
                          fill="#F5A623"
                        />
                        <path
                          d={`M${cx} ${topY - 21.5} C${cx + 3.4} ${topY - 15.5} ${cx + 3} ${topY - 9.8} ${cx} ${topY - 8.5} C${cx - 3} ${topY - 9.8} ${cx - 3.4} ${topY - 15.5} ${cx} ${topY - 21.5} Z`}
                          fill="#FFF9DE"
                        />
                      </g>
                    </g>
                  )}

                  {/* Rising Smoke Wisp */}
                  {hasSmoke && (
                    <g className="animate-smoke-wisp">
                      <circle cx={cx} cy={topY - 12} r="3.8" fill="#D6D3D1" fillOpacity="0.5" />
                      <circle cx={cx + 3} cy={topY - 20} r="5.2" fill="#A8A29E" fillOpacity="0.32" />
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Quiet Live Breath Level Bar (visible while listening) */}
        {micStatus === 'listening' && !wishMade && (
          <div className="mb-5 px-4">
            <div className="h-1.5 w-full rounded-full bg-white/12 overflow-hidden">
              <div
                className="h-full bg-[#F5A623] transition-transform duration-75 origin-left"
                style={{ transform: `scaleX(${Math.max(0.03, breathLevel)})` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-[#FAF9F6]/60">
              Listening for your breath… keep blowing gently
            </p>
          </div>
        )}

        {/* Mic Error Helper Message */}
        {(micStatus === 'denied' || micStatus === 'unsupported') && !wishMade && (
          <p className="mb-4 text-xs text-[#F5C59A]">
            {micStatus === 'denied'
              ? 'Microphone access was blocked — you can tap the flames or use the button below.'
              : 'Microphone is unavailable on this browser — tap the flames to blow them out.'}
          </p>
        )}

        {/* Secret Wish Reveal once all candles are out */}
        {wishMade && secretWish.trim() && (
          <div className="mb-6 pt-5 border-t border-white/12 animate-gentle-fade">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5B94C] mb-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>A Little Note</span>
            </div>
            <p className="font-display italic text-sm sm:text-[15px] leading-relaxed text-[#FAF9F6]/90">
              {secretWish}
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="relative flex flex-col sm:flex-row items-center justify-center gap-2.5">
          {!wishMade ? (
            <>
              {micStatus === 'listening' ? (
                <button
                  type="button"
                  onClick={() => {
                    stopMicrophone();
                    setMicStatus('idle');
                  }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-medium bg-white/12 hover:bg-white/20 text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MicOff className="w-3.5 h-3.5" />
                  Stop Mic
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startMicrophone}
                  disabled={micStatus === 'starting'}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-medium bg-[#C83E4D] hover:bg-[#AE303E] text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5" />
                  {micStatus === 'starting' ? 'Enabling Mic…' : 'Use Mic to Blow'}
                </button>
              )}

              <button
                type="button"
                onClick={blowOutAll}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-medium bg-white/10 hover:bg-white/18 text-white/90 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Flame className="w-3.5 h-3.5" />
                Blow Out Now
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleRelight}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-medium bg-[#C83E4D] hover:bg-[#AE303E] text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Relight Candles
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-medium bg-white/12 hover:bg-white/20 text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Back to Letter
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
