'use client';
import { useEffect, useRef } from 'react';
import { motion, useAnimate, useReducedMotion } from 'motion/react';
import { JUZ, JUZ_NAMES, partName, partPlace, tileStyle, unitOf, type SplitBy } from '@/lib/juz';
import type { Assignment, Member } from '@/lib/khatm/client';
import { cn } from './ui';

export function CheckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={cn('size-4', className)}>
      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={cn('size-3.5', className)}>
      <path d="M8 4.2C6.6 3.2 4.6 3 2.5 3.3v8.9c2.1-.3 4.1-.1 5.5.9 1.4-1 3.4-1.2 5.5-.9V3.3C11.4 3 9.4 3.2 8 4.2zM8 4.2v8.9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

function statusLabel(a: Assignment, owner?: Member, mine?: boolean) {
  const who = mine ? 'you' : owner?.display_name ?? 'someone';
  if (a.status === 'completed') return `completed by ${who}`;
  if (a.status === 'in_progress' && owner?.status === 'invited') return `set aside for ${who}, who hasn’t joined yet`;
  if (a.status === 'in_progress') return `being read by ${who}`;
  return 'open to claim';
}

export function JuzTile({
  a, owner, mine, onSelect, highlight,
}: { a: Assignment; owner?: Member; mine: boolean; onSelect: (n: number) => void; highlight?: boolean }) {
  const [scope, animate] = useAnimate();
  const prev = useRef(a.status);
  const reduce = useReducedMotion();

  // The stamp: a finished juz presses into the grid and sends out a ring of its colour.
  useEffect(() => {
    if (prev.current !== 'completed' && a.status === 'completed' && !reduce && scope.current) {
      animate(scope.current, { scale: [1, 0.86, 1.08, 1] }, { duration: 0.55, ease: [0.23, 1, 0.32, 1] });
      const ring = scope.current.querySelector('[data-ring]');
      if (ring) animate(ring, { opacity: [0.9, 0], scale: [0.9, 1.6] }, { duration: 0.7, ease: 'easeOut' });
    } else if (prev.current === 'available' && a.status === 'in_progress' && !reduce && scope.current) {
      animate(scope.current, { rotateY: [90, 0] }, { duration: 0.4, ease: [0.23, 1, 0.32, 1] });
    }
    prev.current = a.status;
  }, [a.status, animate, reduce, scope]);

  const n = a.juz_number;
  const done = a.status === 'completed';
  const reading = a.status === 'in_progress';
  const waiting = reading && owner?.status === 'invited';

  return (
    <button
      ref={scope}
      type="button"
      onClick={() => onSelect(n)}
      style={tileStyle}
      aria-label={`Juz ${n}, ${JUZ_NAMES[n - 1]}, ${statusLabel(a, owner, mine)}`}
      className={cn(
        'group relative grid aspect-square w-full place-items-center rounded-[14px] [transform-style:preserve-3d]',
        'transition-[box-shadow,background-color] duration-200 active:scale-[0.96] active:transition-transform',
        done && 'bg-[var(--tile)] text-[var(--tile-on)]',
        reading && !waiting && !mine && 'bg-[var(--tile-tint)] text-[var(--tile-deep)]',
        waiting && 'bg-paper-2 text-[var(--tile-deep)] outline-[1.5px] outline-dashed -outline-offset-[1.5px] outline-[var(--tile-line)]',
        // Yours: a white tile with a solid dot, flat, rather than a hard outline.
        mine && !done && 'bg-card text-ink shadow-[inset_0_0_0_1px_rgb(20_20_20/0.07)]',
        !done && !reading && 'bg-card text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-paper-2',
        highlight && !done && !reading && 'shimmer-once',
      )}
    >
      <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 shadow-[0_0_0_3px_var(--tile)]" />
      <span className="font-display text-[17px] leading-none font-semibold tracking-[-0.02em] tabular">{n}</span>
      {/* A tiny dot says "someone is on it" without crowding the tile with names. */}
      {(mine || (reading && !waiting)) && <span aria-hidden className={cn('absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded-full', mine ? 'size-[5px] bg-current' : 'size-1 bg-current opacity-45')} />}
    </button>
  );
}

export function JuzGrid({
  juz, members, myMemberId, onSelect, shimmer, split = 'juz',
}: { juz: Assignment[]; members: Member[]; myMemberId?: string; onSelect: (n: number) => void; shimmer?: boolean; split?: SplitBy }) {
  const byId = new Map(members.map((m) => [m.id, m]));
  const tile = (a: Assignment) => ({ a, owner: a.participant_id ? byId.get(a.participant_id) : undefined, mine: !!myMemberId && a.participant_id === myMemberId });
  if (split === 'hizb') {
    const byN = new Map(juz.map((a) => [a.juz_number, a]));
    return (
      <motion.ul
        className="grid grid-cols-6 gap-2.5 lg:grid-cols-10"
        initial="hidden"
        animate="show"
        variants={{ show: { transition: { staggerChildren: 0.012 } } }}
        aria-label="The 30 juz, each in two hizb"
      >
        {JUZ.map((j) => {
          const first = byN.get(j * 2 - 1), second = byN.get(j * 2);
          if (!first || !second) return null;
          return (
            <motion.li key={j} variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }} transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}>
              <SplitTile juz={j} first={tile(first)} second={tile(second)} onSelect={onSelect} highlight={shimmer} />
            </motion.li>
          );
        })}
      </motion.ul>
    );
  }
  return (
    <motion.ul
      className="grid grid-cols-6 gap-2.5 [perspective:800px] lg:grid-cols-10"
      initial="hidden"
      animate="show"
      variants={{ show: { transition: { staggerChildren: 0.012 } } }}
      aria-label={`The ${unitOf(split).total} ${unitOf(split).word}`}
    >
      {juz.map((a) => (
        <motion.li key={a.juz_number} variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }} transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}>
          <JuzTile
            a={a}
            owner={a.participant_id ? byId.get(a.participant_id) : undefined}
            mine={!!myMemberId && a.participant_id === myMemberId}
            onSelect={onSelect}
            highlight={shimmer}
          />
        </motion.li>
      ))}
    </motion.ul>
  );
}

type Half = { a: Assignment; owner?: Member; mine: boolean };

/** The fill and text colours of one half, matching the states of a whole tile. */
function halfLook({ a, owner, mine }: Half) {
  const done = a.status === 'completed', reading = a.status === 'in_progress', waiting = reading && owner?.status === 'invited';
  if (done) return { bg: 'var(--tile)', fg: 'var(--tile-on)', dot: false };
  if (mine) return { bg: 'var(--color-card)', fg: 'var(--color-ink)', dot: true };
  if (waiting) return { bg: 'var(--color-paper-2)', fg: 'var(--tile-deep)', dot: false };
  if (reading) return { bg: 'var(--tile-tint)', fg: 'var(--tile-deep)', dot: true };
  return { bg: 'var(--color-card)', fg: 'var(--color-ink-2)', dot: false };
}

/**
 * One juz drawn as two hizb: the right half is the first hizb (the Qur'an reads right to
 * left), the left half the second. Each half is its own button and fills on its own;
 * when both are done the tile is solid, the same as a finished juz. The juz number sits
 * across both halves, drawn once per half so each half's copy takes that half's colour.
 */
function SplitTile({ juz, first, second, onSelect, highlight }: { juz: number; first: Half; second: Half; onSelect: (n: number) => void; highlight?: boolean }) {
  const [scope, animate] = useAnimate();
  const reduce = useReducedMotion();
  const both = first.a.status === 'completed' && second.a.status === 'completed';
  const prev = useRef({ f: first.a.status, s: second.a.status });

  useEffect(() => {
    const was = prev.current;
    const finished = (was.f !== 'completed' && first.a.status === 'completed') || (was.s !== 'completed' && second.a.status === 'completed');
    if (finished && !reduce && scope.current) {
      animate(scope.current, { scale: [1, 0.9, 1.05, 1] }, { duration: 0.5, ease: [0.23, 1, 0.32, 1] });
      if (both) {
        const ring = scope.current.querySelector('[data-ring]');
        if (ring) animate(ring, { opacity: [0.9, 0], scale: [0.9, 1.6] }, { duration: 0.7, ease: 'easeOut' });
      }
    }
    prev.current = { f: first.a.status, s: second.a.status };
  }, [first.a.status, second.a.status, both, animate, reduce, scope]);

  const halves = [{ h: second, side: 'left' as const }, { h: first, side: 'right' as const }];
  const anyOpen = first.a.status === 'available' || second.a.status === 'available';
  return (
    <div ref={scope} style={tileStyle}
      className={cn('relative aspect-square w-full overflow-hidden rounded-[14px] shadow-[inset_0_0_0_1px_var(--color-line)]', highlight && anyOpen && 'shimmer-once')}>
      <span data-ring aria-hidden className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] opacity-0 shadow-[0_0_0_3px_var(--tile)]" />
      {halves.map(({ h, side }) => {
        const look = halfLook(h);
        const n = h.a.juz_number;
        return (
          <button key={side} type="button" onClick={() => onSelect(h.a.juz_number)}
            aria-label={`Hizb ${n}, ${partPlace('hizb', n).toLowerCase()}, ${partName('hizb', n)}, ${statusLabel(h.a, h.owner, h.mine)}`}
            className={cn('absolute inset-y-0 w-1/2 overflow-hidden transition-[background-color,filter] duration-200 hover:brightness-[0.97] active:brightness-90', side === 'left' ? 'left-0' : 'right-0')}
            style={{ background: look.bg }}>
            {/* This half's copy of the number, positioned against the whole tile and clipped by the half. */}
            <span aria-hidden className={cn('absolute inset-y-0 grid w-[200%] place-items-center', side === 'left' ? 'left-0' : 'right-0')} style={{ color: look.fg }}>
              <span className="font-display text-[17px] leading-none font-semibold tracking-[-0.02em] tabular">{juz}</span>
            </span>
            {look.dot && <span aria-hidden className={cn('absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded-full bg-current', h.mine ? 'size-[5px]' : 'size-1 opacity-45')} style={{ color: look.fg }} />}
          </button>
        );
      })}
      {/* The seam between the two hizb, hidden once the juz is whole. */}
      {!both && <span aria-hidden className="pointer-events-none absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-[var(--color-line-2)] opacity-80" />}
    </div>
  );
}

/** Legend that doesn't rely on colour: each state has its own shape and word. */
/** The key, drawn with the same tiles the grid uses, so every state reads the same in both places. */
export function GridLegend({ split = 'juz' }: { split?: SplitBy }) {
  const swatch = 'relative size-4 rounded-[5px]';
  const dot = 'absolute bottom-[3px] left-1/2 -translate-x-1/2 rounded-full';
  return (
    <ul style={tileStyle} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-ink-2" aria-label="Key">
      <li className="flex items-center gap-1.5"><span aria-hidden className={cn(swatch, 'bg-card shadow-[inset_0_0_0_1px_var(--color-line-2)]')} />Open</li>
      <li className="flex items-center gap-1.5"><span aria-hidden className={cn(swatch, 'bg-[var(--tile-tint)] text-[var(--tile-deep)]')}><span className={cn(dot, 'size-[3px] bg-current opacity-60')} /></span>Being read</li>
      <li className="flex items-center gap-1.5"><span aria-hidden className={cn(swatch, 'bg-card text-ink shadow-[inset_0_0_0_1px_var(--color-line-2)]')}><span className={cn(dot, 'size-1 bg-current')} /></span>Yours</li>
      <li className="flex items-center gap-1.5"><span aria-hidden className={cn(swatch, 'bg-[var(--tile)]')} />Done</li>
      {split === 'hizb' && (
        <li className="flex items-center gap-1.5">
          <span aria-hidden className={cn(swatch, 'overflow-hidden shadow-[inset_0_0_0_1px_var(--color-line-2)]')} style={{ background: 'linear-gradient(90deg, var(--color-card) 50%, var(--tile) 50%)' }} />
          Each half is a hizb
        </li>
      )}
    </ul>
  );
}
