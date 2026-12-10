export function targetText(label: string | null, date: string | null) {
  const when = date ? new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) : null;
  if (label === 'night_27') return when ? `By the 27th night · ${when}` : 'By the 27th night';
  if (label === 'eid') return when ? `By Eid · ${when}` : 'By Eid';
  if (when) return `By ${when}`;
  return null;
}

export function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d < 7 ? `${d}d ago` : new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * A deadline people can act on: "13:33 today", "Sat 13:33" within the week,
 * and with the date beyond that ("Sat 9 Jan, 13:33"), so a weekday never means
 * a Saturday weeks away.
 */
export function deadlineText(iso: string, now = new Date()) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const days = (d.getTime() - now.getTime()) / 864e5;
  if (d.toDateString() === now.toDateString()) return `${time} today`;
  if (days > 0 && days < 6) return `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`;
  const date = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
  return `${date}, ${time}`;
}

/**
 * The name to use when space is short: the first name, keeping the words that
 * belong with it ("Abdul Rahman", "عبد الرحمن", "Umm Kulthum", "Dr. Ibrahim"),
 * since "Abdul" or "عبد" alone isn't the person's name.
 */
const JOINED = new Set(['abd', 'abdul', 'abdel', 'abdur', 'abdus', 'abdi', 'abu', 'abou', 'umm', 'um', 'ibn', 'bin', 'bint', 'al', 'el',
  'dr', 'dr.', 'imam', 'sheikh', 'shaykh', 'ustadh', 'ustadha', 'hajj', 'hajji', 'hajjah', 'haji', 'sister', 'brother', 'auntie', 'aunty', 'uncle',
  'عبد', 'أبو', 'ابو', 'أم', 'ام', 'بن', 'بنت', 'الشيخ', 'شيخ']);

export function shortName(name: string) {
  // Leading emoji or symbols ("🌙 Maryam") aren't the name.
  const all = name.trim().split(/\s+/).filter(Boolean);
  const from = all.findIndex((w) => /\p{L}/u.test(w));
  const words = from > 0 ? all.slice(from) : all;
  if (words.length <= 1) return words[0] ?? name;
  let i = 0;
  while (i < words.length - 1 && JOINED.has(words[i].toLocaleLowerCase())) i++;
  return words.slice(0, i + 1).join(' ');
}
