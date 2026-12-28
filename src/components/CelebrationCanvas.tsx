import React, { useEffect, useRef } from 'react';
import { AnimationTheme } from '../types/birthday';

export interface CelebrationBurstRequest {
  id: number;
  originX?: number;
  originY?: number;
  intensity?: 'normal' | 'grand';
}

interface CelebrationCanvasProps {
  theme: AnimationTheme;
  burstRequest: CelebrationBurstRequest | null;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  rotation: number;
  vRot: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: 'ribbon' | 'circle' | 'diamond';
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  alpha: number;
  color: string;
}

const EDITORIAL_CONFETTI_COLORS = [
  '#C83E4D', // Cinnabar rose
  '#D99B26', // Champagne gold
  '#E8C5B0', // Soft blush linen
  '#6E8B74', // Muted sage
  '#292524', // Warm ink charcoal
  '#E07A5F', // Warm coral
];

export const CelebrationCanvas: React.FC<CelebrationCanvasProps> = ({ theme, burstRequest }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const confettiRef = useRef<ConfettiPiece[]>([]);
  const ambientRef = useRef<AmbientParticle[]>([]);
  const reducedMotionRef = useRef(false);

  // Trigger confetti burst whenever burstRequest changes
  useEffect(() => {
    if (!burstRequest || reducedMotionRef.current) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ox = burstRequest.originX ?? width * 0.5;
    const oy = burstRequest.originY ?? height * 0.38;
    const count = burstRequest.intensity === 'grand' ? 110 : 68;

    const shapes: ConfettiPiece['shape'][] = ['ribbon', 'ribbon', 'circle', 'diamond'];
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
      const speed = (burstRequest.intensity === 'grand' ? 5.2 : 4.2) + Math.random() * 6.8;
      confettiRef.current.push({
        x: ox + (Math.random() - 0.5) * 40,
        y: oy + (Math.random() - 0.5) * 24,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.6 - Math.random() * 2.5,
        size: 5 + Math.random() * 6,
        aspect: 0.45 + Math.random() * 0.45,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.18,
        color: EDITORIAL_CONFETTI_COLORS[Math.floor(Math.random() * EDITORIAL_CONFETTI_COLORS.length)],
        alpha: 1,
        life: 0,
        maxLife: 130 + Math.random() * 90,
        shape: shapes[Math.floor(Math.random() * shapes.length)],
      });
    }
  }, [burstRequest]);

  // Reset ambient particles when theme changes
  useEffect(() => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const count = theme === 'minimal' ? 0 : theme === 'lanterns' ? 14 : theme === 'starlight' ? 28 : 16;

    ambientRef.current = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.28,
      vy: theme === 'lanterns' ? -(0.22 + Math.random() * 0.35) : theme === 'starlight' ? -(0.12 + Math.random() * 0.24) : 0.26 + Math.random() * 0.38,
      size: theme === 'lanterns' ? 8 + Math.random() * 8 : theme === 'starlight' ? 1.8 + Math.random() * 2.4 : 4 + Math.random() * 4.5,
      phase: Math.random() * Math.PI * 2,
      alpha: theme === 'lanterns' ? 0.22 + Math.random() * 0.2 : 0.25 + Math.random() * 0.25,
      color:
        theme === 'lanterns'
          ? '#D99B26'
          : theme === 'starlight'
            ? '#C89B3C'
            : EDITORIAL_CONFETTI_COLORS[Math.floor(Math.random() * EDITORIAL_CONFETTI_COLORS.length)],
    }));
  }, [theme]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mediaQuery.matches;
    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mediaQuery.addEventListener('change', handleMotionChange);

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => mediaQuery.removeEventListener('change', handleMotionChange);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return () => mediaQuery.removeEventListener('change', handleMotionChange);
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let tick = 0;

    const render = () => {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      if (!reducedMotionRef.current) {
        // 1. Ambient theme particles
        for (const p of ambientRef.current) {
          p.x += p.vx + Math.sin(tick * 0.015 + p.phase) * 0.25;
          p.y += p.vy;

          if (p.y < -30) {
            p.y = height + 20;
            p.x = Math.random() * width;
          } else if (p.y > height + 30) {
            p.y = -20;
            p.x = Math.random() * width;
          }
          if (p.x < -30) p.x = width + 20;
          if (p.x > width + 30) p.x = -20;

          ctx.save();
          if (theme === 'lanterns') {
            const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.size * 2.4);
            glow.addColorStop(0, `rgba(217, 155, 38, ${p.alpha * 1.15})`);
            glow.addColorStop(0.55, `rgba(200, 62, 77, ${p.alpha * 0.4})`);
            glow.addColorStop(1, 'rgba(217, 155, 38, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 2.4, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(255, 244, 214, ${p.alpha * 1.4})`;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, p.size * 0.45, p.size * 0.62, 0, 0, Math.PI * 2);
            ctx.fill();
          } else if (theme === 'starlight') {
            const twinkle = 0.5 + 0.5 * Math.sin(tick * 0.04 + p.phase);
            ctx.globalAlpha = p.alpha * (0.4 + twinkle * 0.9);
            ctx.fillStyle = p.color;
            ctx.translate(p.x, p.y);
            ctx.beginPath();
            for (let s = 0; s < 4; s += 1) {
              const a = (s * Math.PI) / 2;
              const rOuter = p.size * 2;
              const rInner = p.size * 0.45;
              ctx.lineTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
              ctx.lineTo(Math.cos(a + Math.PI / 4) * rInner, Math.sin(a + Math.PI / 4) * rInner);
            }
            ctx.closePath();
            ctx.fill();
          } else if (theme === 'confetti') {
            ctx.globalAlpha = p.alpha * 0.7;
            ctx.fillStyle = p.color;
            ctx.translate(p.x, p.y);
            ctx.rotate(tick * 0.02 + p.phase);
            ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.55);
          }
          ctx.restore();
        }

        // 2. Active confetti burst physics
        const active: ConfettiPiece[] = [];
        for (const c of confettiRef.current) {
          c.life += 1;
          if (c.life >= c.maxLife) continue;
          c.vx *= 0.985;
          c.vy = c.vy * 0.985 + 0.14; // Gentle gravity
          c.x += c.vx + Math.sin(c.life * 0.08 + c.rotation) * 0.35;
          c.y += c.vy;
          c.rotation += c.vRot;

          const fadeStart = c.maxLife * 0.65;
          c.alpha = c.life > fadeStart ? 1 - (c.life - fadeStart) / (c.maxLife - fadeStart) : 1;

          ctx.save();
          ctx.globalAlpha = Math.max(0, c.alpha);
          ctx.translate(c.x, c.y);
          ctx.rotate(c.rotation);
          ctx.scale(1, Math.cos(c.life * 0.14 + c.rotation) * 0.65 + 0.35);
          ctx.fillStyle = c.color;

          if (c.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, c.size * 0.45, 0, Math.PI * 2);
            ctx.fill();
          } else if (c.shape === 'diamond') {
            ctx.beginPath();
            ctx.moveTo(0, -c.size * 0.6);
            ctx.lineTo(c.size * 0.5, 0);
            ctx.lineTo(0, c.size * 0.6);
            ctx.lineTo(-c.size * 0.5, 0);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillRect(-c.size / 2, (-c.size * c.aspect) / 2, c.size, c.size * c.aspect);
          }
          ctx.restore();
          active.push(c);
        }
        confettiRef.current = active;
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      mediaQuery.removeEventListener('change', handleMotionChange);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40"
    />
  );
};
