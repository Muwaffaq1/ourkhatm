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

const LABELS: Record<Rule, [name: string, hint: string]> = {
  silent: ['Not pronounced', 'Hamzat al-wasl, silent letters, lam shamsiyyah'],
  madd2: ['Madd, 2 counts', 'Natural lengthening'],
  madd246: ['Madd, 2, 4 or 6 counts', 'Permissible lengthening'],
  madd45: ['Madd, 4 or 5 counts', 'Obligatory lengthening'],
  madd6: ['Madd, 6 counts', 'Necessary lengthening'],
  ghunnah: ['Ghunnah', 'Nasal sound, 2 counts'],
  qalqalah: ['Qalqalah', 'Echoing bounce'],
  ikhfa: ['Ikhfa', 'Hidden noon or meem'],
  idgham: ['Idgham with ghunnah', 'Merged, with nasal sound'],
  idghamNoGhunnah: ['Idgham without ghunnah', 'Merged, no nasal sound'],
  iqlab: ['Iqlab', 'Noon turns to meem'],
};

const palette = (theme: string) => COLOURS[theme === 'night' ? 'night' : 'day'];

export function TajweedText({ pieces, theme }: { pieces: TajweedPiece[]; theme: string }) {
  const c = palette(theme);
  return pieces.map(([text, rule], i) => (rule ? <span key={i} style={{ color: c[rule] }}>{text}</span> : text));
}

/**
 * The colour key, shown in reading settings while tajweed colours are on. The settings sheet keeps
 * the app's light surface whatever the page colour, so the key uses the day colours; Night's
 * lighter shades are the same hues.
 */
export function TajweedKey() {
  const c = COLOURS.day;
  return (
    <ul className="grid gap-2 rounded-2xl p-3 shadow-[0_0_0_1px_var(--color-line-2)]" aria-label="Tajweed colour key">
      {RULES.map((r) => (
        <li key={r} className="flex items-start gap-3">
          <span aria-hidden className="mt-1 size-3.5 shrink-0 rounded-full" style={{ background: c[r] }} />
          <span className="min-w-0">
            <span className="block text-[14px] font-medium leading-snug" style={{ color: c[r] }}>{LABELS[r][0]}</span>
            <span className="block text-[12px] leading-snug text-ink-3">{LABELS[r][1]}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
