'use client';
import type { Rule, TajweedPiece } from '@/lib/quran/tajweed';
import { RULES } from '@/lib/quran/tajweed';

/**
 * Tajweed colours, following the usual colour-coded mushaf: grey for letters not pronounced,
 * blues for madd (darker the longer), and a colour each for ghunnah, qalqalah, ikhfa, idgham and
 * iqlab. Light and Sepia share one set; Night has lighter ones. Every colour reaches 3:1 on its
 * page colour (the Arabic is large text).
 */
const COLOURS: Record<'day' | 'night', Record<Rule, string>> = {
  day: {
    silent: '#8a8a8a', madd2: '#3d6cf0', madd246: '#3446e0', madd45: '#2138b8', madd6: '#0b1aa6',
    ghunnah: '#d96400', qalqalah: '#d1000a', ikhfa: '#8e009f', idgham: '#12866a', idghamNoGhunnah: '#2f8a00', iqlab: '#0a86c2',
  },
  night: {
    silent: '#737373', madd2: '#8aa5ff', madd246: '#7d8bff', madd45: '#6f86f5', madd6: '#a7a0ff',
    ghunnah: '#ff9a4a', qalqalah: '#ff5c63', ikhfa: '#dd7ef0', idgham: '#3cc9a4', idghamNoGhunnah: '#7ad455', iqlab: '#4fc8ff',
  },
};

/** [short name for the key, what the rule means, shown when a coloured letter is tapped] */
export const LABELS: Record<Rule, [short: string, meaning: string]> = {
  silent: ['Silent', 'Not pronounced: hamzat al-wasl, a silent letter or lam shamsiyyah'],
  madd2: ['Madd 2', 'Madd: stretch for 2 counts (natural)'],
  madd246: ['Madd 2, 4, 6', 'Madd: stretch for 2, 4 or 6 counts (permissible)'],
  madd45: ['Madd 4, 5', 'Madd: stretch for 4 or 5 counts (obligatory)'],
  madd6: ['Madd 6', 'Madd: stretch for 6 counts (necessary)'],
  ghunnah: ['Ghunnah', 'Ghunnah: a nasal sound held for 2 counts'],
  qalqalah: ['Qalqalah', 'Qalqalah: a light echoing bounce on the letter'],
  ikhfa: ['Ikhfa', 'Ikhfa: the noon or meem is hidden, with a nasal sound'],
  idgham: ['Idgham', 'Idgham with ghunnah: merged into the next letter, with a nasal sound'],
  idghamNoGhunnah: ['Idgham, no ghunnah', 'Idgham without ghunnah: merged into the next letter, no nasal sound'],
  iqlab: ['Iqlab', 'Iqlab: the noon turns into a meem sound, with ghunnah'],
};

const palette = (theme: string) => COLOURS[theme === 'night' ? 'night' : 'day'];

export function TajweedText({ pieces, theme }: { pieces: TajweedPiece[]; theme: string }) {
  const c = palette(theme);
  return pieces.map(([text, rule], i) => (rule ? <span key={i} data-rule={rule} className="cursor-pointer" style={{ color: c[rule] }}>{text}</span> : text));
}

/**
 * A compact colour key for reading settings: one small chip per rule, so it stays a few lines
 * tall. What each rule means shows when a coloured letter is tapped in the reader. The settings
 * sheet takes the app's surface whatever the page colour, so the key follows the app's mode.
 */
export function TajweedKey({ dark = false }: { dark?: boolean }) {
  const c = COLOURS[dark ? 'night' : 'day'];
  return (
    <div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1.5" aria-label="Tajweed colour key">
        {RULES.map((r) => (
          <li key={r} className="flex items-center gap-1.5 text-[13px] font-medium" style={{ color: c[r] }}>
            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: c[r] }} />
            {LABELS[r][0]}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[13px] leading-snug text-ink-3">Tap a coloured letter while reading to see what its rule means.</p>
    </div>
  );
}

/** The rule of the coloured letter that was tapped, if any. */
export function ruleAt(target: EventTarget | null): string | null {
  const el = target instanceof Element ? target.closest<HTMLElement>('[data-rule]') : null;
  const rule = el?.dataset.rule as Rule | undefined;
  return rule && rule in LABELS ? LABELS[rule][1] : null;
}
