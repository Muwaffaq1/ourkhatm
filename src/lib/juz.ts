/** The traditional names of the 30 ajza’, taken from each juz’s opening words. */
export const JUZ_NAMES = [
  'Alif Lām Mīm', 'Sayaqūl', 'Tilka ’r-Rusul', 'Lan Tanālū', 'Wa ’l-Muḥṣanāt',
  'Lā Yuḥibbu ’llāh', 'Wa Idhā Samiʿū', 'Wa Law Annanā', 'Qāla ’l-Malaʾ', 'Wa ’ʿlamū',
  'Yaʿtadhirūn', 'Wa Mā Min Dābbah', 'Wa Mā Ubarriʾu', 'Rubamā', 'Subḥāna ’lladhī',
  'Qāla Alam', 'Iqtaraba', 'Qad Aflaḥa', 'Wa Qāla ’lladhīna', 'Amman Khalaq',
  'Utlu Mā Ūḥiya', 'Wa Man Yaqnut', 'Wa Mā Liya', 'Fa-man Aẓlamu', 'Ilayhi Yuraddu',
  'Ḥā Mīm', 'Qāla Fa-mā Khaṭbukum', 'Qad Samiʿa ’llāh', 'Tabāraka ’lladhī', 'ʿAmma',
] as const;

export const JUZ = Array.from({ length: 30 }, (_, i) => i + 1);

/**
 * A circle is split into 30 juz or 60 hizb. Assignments hold a part number in the
 * circle's split; hizb 2k-1 and 2k are the first and second halves of juz k.
 */
export type SplitBy = 'juz' | 'hizb';

export const UNIT = {
  juz: { word: 'juz', Word: 'Juz', total: 30, pages: 20 },
  hizb: { word: 'hizb', Word: 'Hizb', total: 60, pages: 10 },
} as const;

export const unitOf = (split: SplitBy | null | undefined) => UNIT[split === 'hizb' ? 'hizb' : 'juz'];

/** The juz a part sits in. */
export const juzOf = (split: SplitBy, n: number) => (split === 'hizb' ? Math.ceil(n / 2) : n);

/** "Juz 3" or "Hizb 5". */
export const partLabel = (split: SplitBy, n: number) => `${unitOf(split).Word} ${n}`;

/** The traditional juz name, which a hizb shares with the juz it halves. */
export const partName = (split: SplitBy, n: number) => JUZ_NAMES[juzOf(split, n) - 1];

/** Where a hizb sits: "First half of juz 3". Empty for a juz. */
export const partPlace = (split: SplitBy, n: number) =>
  split === 'hizb' ? `${n % 2 ? 'First' : 'Second'} half of juz ${juzOf(split, n)}` : '';

/** The reading page for a part. */
export const readHref = (split: SplitBy, n: number, code?: string | null) => {
  const q = new URLSearchParams();
  if (split === 'hizb') q.set('hizb', String(n));
  if (code) q.set('circle', code);
  const s = q.toString();
  return `/read/${juzOf(split, n)}${s ? `?${s}` : ''}`;
};

/** One palette for every juz: terracotta tiles, olive for your own. */
/** CSS colours (theme tokens in globals.css), so tiles follow light and dark mode. */
export const TILE = { solid: 'var(--color-tile)', deep: 'var(--color-tile-deep)', tint: 'var(--color-tile-tint)', tintLine: 'var(--color-tile-line)', on: 'var(--color-tile-on)' };
export const MINE = { solid: 'var(--color-mine)', deep: 'var(--color-mine-deep)', tint: 'var(--color-mine-tint)', tintLine: 'var(--color-mine-line)', on: 'var(--color-mine-on)' };

export const tileStyle = {
  ['--tile' as string]: TILE.solid, ['--tile-deep' as string]: TILE.deep, ['--tile-tint' as string]: TILE.tint,
  ['--tile-line' as string]: TILE.tintLine, ['--tile-on' as string]: TILE.on,
} as React.CSSProperties;

/** Soft pastel avatar tones, picked by member id. */
const PEOPLE = [1, 2, 3, 4, 5].map((i) => ({
  solid: `var(--color-person-${i})`, on: `var(--color-person-${i}-on)`, deep: `var(--color-person-${i}-deep)`,
}));

export function personHue(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PEOPLE[h % PEOPLE.length];
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = Array.from(parts[0] ?? '?')[0] ?? '?';
  const second = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] ?? '' : '';
  return (first + second).toUpperCase();
}
