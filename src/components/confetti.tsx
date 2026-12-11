'use client';
import { useEffect, useRef } from 'react';

type Piece = {
  x: number; y: number; vx: number; vy: number; r: number; vr: number;
  w: number; h: number; color: string; shape: 0 | 1 | 2; tilt: number; vt: number;
};

function star(ctx: CanvasRenderingContext2D, size: number) {
  // Eight-point star: two overlapping squares.
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-size / 2, -size / 2, size, size);
}

/**
 * Canvas confetti in terracotta, olive and sand. Fires once when mounted (or when `fire` changes).
 * Respects reduced motion by not running at all.
 */
export function Confetti({ fire = 1, count = 160, origin = 'top', behind = false }: { fire?: number; count?: number; origin?: 'top' | 'center'; behind?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!fire || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
    };
    resize();
    const W = canvas.clientWidth, H = canvas.clientHeight;
    // Canvas needs real colours, not CSS variables. On a dark page the pieces are light.
    const colors = document.documentElement.dataset.theme === 'dark'
      ? ['#e4e3df', '#e4e3df', '#ffffff', '#e58fbf', '#8a8780']
      : ['#1c1c1c', '#1c1c1c', '#141414', '#fbe3f0', '#d8d6d0'];
    const pieces: Piece[] = Array.from({ length: count }, (_, i) => {
      const fromCenter = origin === 'center';
      const angle = fromCenter ? Math.random() * Math.PI * 2 : Math.PI / 2 + (Math.random() - 0.5) * 1.2;
      const speed = fromCenter ? 6 + Math.random() * 9 : 2 + Math.random() * 4;
      return {
        x: fromCenter ? W / 2 : Math.random() * W,
        y: fromCenter ? H * 0.42 : -20 - Math.random() * H * 0.5,
        vx: Math.cos(angle) * speed,
        vy: fromCenter ? Math.sin(angle) * speed - 4 : Math.sin(angle) * speed,
        r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
        w: 6 + Math.random() * 6, h: 4 + Math.random() * 4,
        color: colors[i % colors.length], shape: (i % 3 === 0 ? 1 : 0) as Piece['shape'],
        tilt: Math.random() * Math.PI, vt: 0.05 + Math.random() * 0.08,
      };
    });

    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const elapsed = t - start;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of pieces) {
        p.vy += 0.16; p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx + Math.sin(p.tilt) * 0.6; p.y += p.vy; p.r += p.vr; p.tilt += p.vt;
        if (p.y > H + 30) continue;
        alive++;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, 1 - (elapsed - 3800) / 900));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.scale(1, Math.cos(p.tilt));
        ctx.fillStyle = p.color;
        if (p.shape === 0) ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        else if (p.shape === 1) { ctx.beginPath(); ctx.arc(0, 0, p.h / 1.4, 0, Math.PI * 2); ctx.fill(); }
        else star(ctx, p.w * 0.9);
        ctx.restore();
      }
      if (alive && elapsed < 4800) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fire, count, origin]);

  // `behind` keeps confetti under the content, so it never falls across Qur’an text.
  return <canvas ref={ref} aria-hidden className={`pointer-events-none fixed inset-0 h-full w-full ${behind ? 'z-0' : 'z-[60]'}`} />;
}
