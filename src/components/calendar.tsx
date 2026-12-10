'use client';
import { useMemo, useRef, useState } from 'react';
import { cn } from '@/components/ui';

/**
 * A month calendar for choosing a khatm's finish date.
 * Each day shows its Hijri date underneath, Ramadan days are tinted, and the 27th night
 * and Eid carry a mark, so a family can aim for the days that matter to them.
 * Keyboard: arrows move by day and week, Page Up/Down by month, Home/End to the week's ends.
 */

const hijriFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
const hijriMonthFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'long', year: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const fullFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => {
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), last));
};
const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

function hijri(d: Date) {
  const p = hijriFmt.formatToParts(d);
  return { day: Number(p.find((x) => x.type === 'day')?.value), month: Number(p.find((x) => x.type === 'month')?.value) };
}

/** The Hijri month names a Gregorian month spans, e.g. "Rajab – Sha'ban 1448". */
function hijriSpan(first: Date) {
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const a = hijriMonthFmt.format(first).replace(/\s*AH$/, ''), b = hijriMonthFmt.format(last).replace(/\s*AH$/, '');
  if (a === b) return a;
  const [am, ay] = [a.replace(/\s\d+$/, ''), a.match(/\d+$/)?.[0]];
  return ay === b.match(/\d+$/)?.[0] ? `${am} – ${b}` : `${a} – ${b}`;
}

export function Calendar({ value, onChange, min, id, invalid }: {
  value?: string; onChange: (iso: string) => void; min: string; id?: string; invalid?: boolean;
}) {
  const minDate = useMemo(() => fromIso(min), [min]);
  const [focus, setFocus] = useState(() => (value ? fromIso(value) : minDate));
  const [view, setView] = useState(() => new Date(focus.getFullYear(), focus.getMonth(), 1));
  const gridRef = useRef<HTMLDivElement>(null);

  const days = useMemo(() => {
    const lead = (view.getDay() + 6) % 7; // Monday first
    const count = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    return [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => new Date(view.getFullYear(), view.getMonth(), i + 1))];
  }, [view]);

  const canPrev = view > new Date(minDate.getFullYear(), minDate.getMonth(), 1);

  const move = (next: Date) => {
    if (next < minDate) next = minDate;
    setFocus(next);
    if (!sameMonth(next, view)) setView(new Date(next.getFullYear(), next.getMonth(), 1));
    // Focus the day after React renders the (possibly new) month.
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${iso(next)}"]`)?.focus());
  };

  const onKey = (e: React.KeyboardEvent) => {
    const step: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focus, -1), ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7), ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, -1), PageDown: () => addMonths(focus, 1),
      Home: () => addDays(focus, -((focus.getDay() + 6) % 7)), End: () => addDays(focus, 6 - ((focus.getDay() + 6) % 7)),
    };
    if (step[e.key]) { e.preventDefault(); move(step[e.key]()); }
  };

  const today = iso(new Date());

  return (
    <div id={id} className={cn('rounded-[24px] bg-card px-4 pt-5 pb-5 shadow-[var(--shadow-card)]', invalid && 'shadow-[0_0_0_1.5px_var(--color-danger)]')}>
      <div className="flex items-center gap-2 px-1">
        <div className="min-w-0 flex-1">
          <p aria-live="polite" className="font-display text-[17px] font-semibold tracking-[-0.02em]">{monthFmt.format(view)}</p>
          <p className="mt-0.5 truncate text-[12px] text-ink-3">{hijriSpan(view)}<span className="sr-only">. Small numbers are Hijri dates.</span></p>
        </div>
        <button type="button" disabled={!canPrev} onClick={() => setView((v) => new Date(v.getFullYear(), v.getMonth() - 1, 1))} aria-label="Previous month"
          className="grid size-9 place-items-center rounded-full bg-paper-2 text-ink transition-[background-color,transform] duration-150 hover:bg-sand active:scale-[0.94] disabled:opacity-35">
          <Chevron className="rotate-180" />
        </button>
        <button type="button" onClick={() => setView((v) => new Date(v.getFullYear(), v.getMonth() + 1, 1))} aria-label="Next month"
          className="grid size-9 place-items-center rounded-full bg-paper-2 text-ink transition-[background-color,transform] duration-150 hover:bg-sand active:scale-[0.94]">
          <Chevron />
        </button>
      </div>

      <div className="mt-5 grid grid-cols-7 text-center text-[11px] font-medium text-ink-3" aria-hidden>
        {WEEKDAYS.map((w, i) => <span key={i} title={WEEKDAY_NAMES[i]}>{w}</span>)}
      </div>

      <div ref={gridRef} role="group" aria-label={`Days in ${monthFmt.format(view)}`} onKeyDown={onKey} className="mt-2 grid grid-cols-7 gap-y-1.5">
        {days.map((d, i) => {
          if (!d) return <span key={`x${i}`} />;
          const key = iso(d), h = hijri(d);
          const past = d < minDate, selected = key === value, isToday = key === today;
          const ramadan = h.month === 9, n27 = h.month === 9 && h.day === 26, eid = h.month === 10 && h.day === 1;
          // Roving focus: one day is in the tab order, the focused one if it's in this month, else the first selectable.
          const tabbable = sameMonth(focus, view) ? key === iso(focus) : (!past && (i === days.findIndex((x) => x && x >= minDate)));
          // Ramadan is one soft band per week, rounded where it starts and ends, so the days keep their space.
          const isRam = (x: Date) => hijri(x).month === 9;
          const weekday = (d.getDay() + 6) % 7, last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
          const bandStart = ramadan && (weekday === 0 || d.getDate() === 1 || !isRam(addDays(d, -1)));
          const bandEnd = ramadan && (weekday === 6 || d.getDate() === last || !isRam(addDays(d, 1)));
          const note = eid ? ', Eid al-Fitr' : n27 ? ', the 27th night begins at sunset' : ramadan ? `, ${h.day} Ramadan` : '';
          return (
            <div key={key} className="relative grid h-11 place-items-center">
            {ramadan && <span aria-hidden className={cn('absolute inset-y-0 bg-paper-2', bandStart ? 'left-[3px] rounded-l-full' : 'left-0', bandEnd ? 'right-[3px] rounded-r-full' : 'right-0')} />}
            <button type="button" data-day={key} disabled={past} tabIndex={tabbable ? 0 : -1}
              onClick={() => { setFocus(d); onChange(key); }}
              aria-pressed={selected} aria-current={isToday ? 'date' : undefined}
              aria-label={`${fullFmt.format(d)}${note}`}
              className={cn(
                'relative flex size-11 max-w-full flex-col items-center justify-center rounded-full leading-none tabular',
                'transition-[background-color,transform,box-shadow] duration-150 active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink',
                selected ? 'bg-ink text-card' : ramadan ? 'text-ink hover:bg-sand' : 'text-ink hover:bg-paper-2',
                isToday && !selected && 'shadow-[inset_0_0_0_1.5px_var(--color-ink-3)]',
                past && 'cursor-default text-ink-3/50 hover:bg-transparent active:scale-100',
              )}>
              <span className="text-[15px] font-semibold">{d.getDate()}</span>
              <span className={cn('mt-[3px] text-[9.5px]', selected ? 'text-card/65' : 'text-ink-3')}>{h.day}</span>
              {(eid || n27) && (
                <span aria-hidden className={cn('absolute top-1 right-1 size-1.5 rounded-full', eid ? 'bg-[#c9a24a]' : 'bg-[linear-gradient(135deg,#f4f3ef,#7d7b75)] shadow-[0_0_0_0.5px_rgb(0_0_0/0.15)]')} />
              )}
            </button>
            </div>
          );
        })}
      </div>

      <ul className="mt-5 flex flex-wrap items-center gap-x-4 px-1 gap-y-1.5 text-[12px] text-ink-2" aria-label="Key">
        <li className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-5 rounded-full bg-paper-2" />Ramadan</li>
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-1.5 rounded-full bg-[linear-gradient(135deg,#f4f3ef,#7d7b75)] shadow-[0_0_0_0.5px_rgb(0_0_0/0.2)]" />27th night</li>
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-1.5 rounded-full bg-[#c9a24a]" />Eid</li>
        <li className="flex items-center gap-1.5 text-ink-3"><span aria-hidden className="text-[10px] font-medium">12</span>Hijri date</li>
      </ul>
    </div>
  );
}

function Chevron({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={cn('size-4', className)} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  );
}
