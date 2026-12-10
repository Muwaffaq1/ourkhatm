/**
 * Where we are in the Islamic year (Umm al-Qura calendar, via Intl), so the
 * create form can offer Ramadan targets in Ramadan and neutral ones otherwise.
 */
const hijri = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', day: 'numeric' });

export function hijriOf(d: Date) {
  const parts = hijri.formatToParts(d);
  return {
    month: Number(parts.find((p) => p.type === 'month')?.value),
    day: Number(parts.find((p) => p.type === 'day')?.value),
  };
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

/** The next day (from `from`, inclusive) that falls on a given Hijri month and day. */
function nextHijri(from: Date, month: number, day: number) {
  for (let i = 0; i < 400; i++) {
    const d = addDays(from, i);
    const h = hijriOf(d);
    if (h.month === month && h.day === day) return d;
  }
  return null;
}

export type TargetOption = { value: string; label: string; label_db: string | null; date: string | null };

/**
 * Ramadan (and the month before it): the 27th night and Eid.
 * Any other time: a week, a month, or before the next Ramadan when it is near.
 */
export function targetOptions(now = new Date()): { options: TargetOption[]; fallback: string } {
  const h = hijriOf(now);
  const opts: TargetOption[] = [];
  const ramadanSeason = h.month === 9 || h.month === 8;

  if (ramadanSeason) {
    if (h.month === 8 || h.day < 27) {
      const n27 = nextHijri(now, 9, 27);
      opts.push({ value: 'night_27', label: '27th night', label_db: 'night_27', date: n27 ? iso(addDays(n27, -1)) : null });
    }
    const eid = nextHijri(now, 10, 1);
    opts.push({ value: 'eid', label: 'Eid', label_db: 'eid', date: eid ? iso(eid) : null });
  } else {
    opts.push({ value: 'week', label: 'In a week', label_db: 'custom', date: iso(addDays(now, 7)) });
    opts.push({ value: 'month', label: 'In a month', label_db: 'custom', date: iso(addDays(now, 30)) });
    const ramadan = nextHijri(now, 9, 1);
    if (ramadan && (ramadan.getTime() - now.getTime()) / 864e5 <= 90) {
      opts.push({ value: 'ramadan', label: 'Before Ramadan', label_db: 'custom', date: iso(addDays(ramadan, -1)) });
    }
  }
  opts.push({ value: 'custom', label: 'Pick a date', label_db: 'custom', date: null });
  opts.push({ value: 'none', label: 'No deadline', label_db: null, date: null });
  return { options: opts, fallback: opts[0].value };
}
