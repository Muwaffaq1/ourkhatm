'use client';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { JUZ, tileStyle } from '@/lib/juz';
import { cn } from './ui';

// A believable circle mid-Ramadan: who's reading what, and the order juz get finished.
const FINISH_ORDER = [1, 2, 4, 3, 5, 7, 6, 9, 8, 11, 10, 13, 12, 15, 14, 17, 16, 19, 18, 21, 20, 23];
const READING = [22, 24, 25, 27];

/** Hero illustration made of the product itself: the grid filling in, juz by juz. */
export function HeroMosaic() {
  const reduce = useReducedMotion();
  const [done, setDone] = useState(reduce ? FINISH_ORDER.length : 6);

  useEffect(() => {
    if (reduce || done >= FINISH_ORDER.length) return;
    const t = setTimeout(() => setDone((d) => d + 1), done < 10 ? 260 : 380);
    return () => clearTimeout(t);
  }, [done, reduce]);

  const finished = new Set(FINISH_ORDER.slice(0, done));

  return (
    <div aria-hidden className="relative">
      <div className="mb-3 flex items-baseline justify-between px-0.5">
        <p className="font-display text-[17px] font-semibold">The Rahman family</p>
        <p className="text-[13px] text-ink-3 tabular">{done}/30</p>
      </div>
      <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
        {JUZ.map((n) => {
          const isDone = finished.has(n);
          const reading = !isDone && (READING.includes(n) || FINISH_ORDER.slice(done).includes(n));
          const yours = n === 7;
          return (
            <motion.div
              key={n}
              style={tileStyle}
              animate={isDone && !reduce ? { scale: [0.88, 1.06, 1] } : undefined}
              transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
              className={cn(
                'relative grid aspect-square place-items-center rounded-[12px] sm:rounded-[14px]',
                isDone ? 'bg-[var(--tile)] text-[var(--tile-on)]' : reading ? 'bg-[var(--tile-tint)] text-[var(--tile-deep)]' : 'bg-card text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)]',
                yours && !isDone && 'shadow-[inset_0_0_0_1.5px_var(--color-ink)]',
              )}
            >
              <span className="font-display text-[14px] leading-none font-semibold tabular sm:text-[16px]">{n}</span>
              {reading && <span className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-current opacity-60" />}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
