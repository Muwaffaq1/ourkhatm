'use client';
import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { personHue, unitOf, type SplitBy } from '@/lib/juz';
import type { Member } from '@/lib/khatm/client';
import { plural, shortName, targetText } from '@/lib/format';
import { Confetti } from './confetti';
import { Avatar, Button } from './ui';

const ease = [0.23, 1, 0.32, 1] as const;

function juzLabel(list: number[], W: string) {
  const s = [...list].sort((a, b) => a - b);
  const run = s[s.length - 1] - s[0] === s.length - 1;
  return s.length === 1 ? `${W} ${s[0]}` : run ? `${W} ${s[0]}–${s[s.length - 1]}` : `${W} ${s.join(', ')}`;
}

/** The moment someone joins: their avatar drops into the circle and the grid invites a claim. */
export function JoinWelcome({
  me, members, circleName, open, mine = [], targetLabel, targetDate, onDone, split = 'juz',
}: {
  split?: SplitBy; me: Member; members: Member[]; circleName: string; open: number; mine?: number[];
  targetLabel: string | null; targetDate: string | null; onDone: () => void;
}) {
  const reduce = useReducedMotion();
  const unit = unitOf(split);
  const others = members.filter((m) => m.id !== me.id).slice(-5);
  const first = shortName(me.display_name);
  const target = targetText(targetLabel, targetDate);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const t = setTimeout(() => button.current?.focus(), 900);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onDone();
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey); };
  }, [onDone]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-paper px-6 text-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
    >
      <Confetti count={50} origin="center" behind />

      <div className="relative z-10 flex flex-col items-center">
        <div className="flex items-center" aria-hidden>
          {others.map((m, i) => (
            <motion.span key={m.id} className="-ml-3 first:ml-0" initial={reduce ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.05, duration: 0.4, ease }}>
              <Avatar name={m.display_name} colors={personHue(m.id)} size={48} />
            </motion.span>
          ))}
          <motion.span
            className="relative -ml-3 first:ml-0"
            initial={reduce ? false : { y: -140, scale: 1.4, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 17, delay: 0.35 }}
          >
            <Avatar name={me.display_name} colors={personHue(me.id)} size={64} className="ring-4" />
            <motion.span
              className="absolute inset-0 rounded-full"
              style={{ boxShadow: '0 0 0 3px var(--color-olive)' }}
              initial={{ opacity: 0, scale: 1 }}
              animate={reduce ? undefined : { opacity: [0, 0.8, 0], scale: [1, 1.7] }}
              transition={{ delay: 0.62, duration: 0.8, ease: 'easeOut' }}
            />
          </motion.span>
        </div>

        <motion.div initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.5, ease }}>
          <h1 id="welcome-title" className="mt-8 font-display text-[44px] leading-[1.02] font-semibold tracking-[-0.025em]">
            You’re in, {first}.
          </h1>
          <p className="mx-auto mt-4 max-w-[22rem] text-[17px] leading-relaxed text-ink-2">
            Welcome to <span className="font-medium text-ink">{circleName}</span>.{' '}
            {mine.length > 0
              ? <>{juzLabel(mine, unit.Word)} {mine.length === 1 ? 'is' : 'are'} yours to read.</>
              : <>You’re one of {plural(members.filter((m) => m.status === 'active').length, 'reader')}
                {open > 0 ? <>, and {plural(open, unit.word, unit.word)} {open === 1 ? 'is' : 'are'} waiting for someone to pick {open === 1 ? 'it' : 'them'} up.</> : '.'}</>}
          </p>
          {target && <p className="mt-3 inline-flex rounded-full bg-card px-3 py-1.5 text-sm font-medium text-ink-2 shadow-[0_0_0_1px_var(--color-line)]">{target}</p>}
        </motion.div>

        <motion.div className="mt-10 w-full max-w-[320px]" initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8, duration: 0.5, ease }}>
          <Button ref={button} size="lg" className="w-full" onClick={onDone}>{mine.length > 0 ? 'Start reading' : open > 0 ? `Pick your ${unit.word}` : 'See the circle'}</Button>
        </motion.div>
      </div>
    </motion.div>
  );
}
