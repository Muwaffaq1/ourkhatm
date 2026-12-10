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

/** One palette for every juz: terracotta tiles, olive for your own. */
export const TILE = { solid: '#1c1c1c', deep: '#5a5853', tint: '#eeede9', tintLine: '#d8d6d0', on: '#ffffff' };
export const MINE = { solid: '#141414', deep: '#000000', tint: '#efefec', tintLine: '#d4d3ce', on: '#ffffff' };

export const tileStyle = {
  ['--tile' as string]: TILE.solid, ['--tile-deep' as string]: TILE.deep, ['--tile-tint' as string]: TILE.tint,
  ['--tile-line' as string]: TILE.tintLine, ['--tile-on' as string]: TILE.on,
} as React.CSSProperties;

/** Soft pastel avatar tones, picked by member id. */
const PEOPLE = [
  { solid: '#ece6f6', on: '#4f3f7a', deep: '#6b5aa0' },
  { solid: '#fbe3f0', on: '#87355f', deep: '#b24a80' },
  { solid: '#d6eee2', on: '#28654a', deep: '#358562' },
  { solid: '#fbe6db', on: '#8a4527', deep: '#b55d35' },
  { solid: '#dcebf8', on: '#2c5781', deep: '#3b72a8' },
];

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
