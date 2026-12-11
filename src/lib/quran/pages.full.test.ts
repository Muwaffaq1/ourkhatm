/**
 * The whole Qur'an, page by page, as the page view will lay it out. It reads every juz and
 * every hizb from a running copy of the app, so it checks the live Quran Foundation data
 * as well as the code. Skipped in a plain `npm test`; run it with
 *
 *   npm run check:pages                                  (against the dev server)
 *   MUSHAF_CHECK_URL=https://… npm run check:pages      (against a deployed copy)
 *
 * whenever the data source or the page code changes, and before a release.
 */
import { describe, expect, it } from 'vitest';
import { fixPageTurns, HIZB_PAGES, JUZ_START, MUSHAF_PAGES, pageProblems, type PlacedVerse } from './pages';

const base = process.env.MUSHAF_CHECK_URL;
type Chunk = { verses: (PlacedVerse & { words?: { page: number; line: number }[] })[]; totalPages: number };

async function load(juz: number, hizb?: number): Promise<PlacedVerse[]> {
  const get = async (page: number): Promise<Chunk> => {
    const res = await fetch(`${base}/api/quran/juz/${juz}?page=${page}${hizb ? `&hizb=${hizb}` : ''}&v=3`);
    if (!res.ok) throw new Error(`juz ${juz}${hizb ? ` hizb ${hizb}` : ''} page ${page}: HTTP ${res.status}`);
    return res.json();
  };
  const first = await get(1);
  const rest = await Promise.all(Array.from({ length: first.totalPages - 1 }, (_, i) => get(i + 2)));
  return [first, ...rest].flatMap((c) => c.verses);
}

/** Run a few at a time: the API is rate-limited. */
async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const pagesOf = (vs: PlacedVerse[]) => vs.flatMap((v) => (v.words ?? []).map((w) => w.page));

describe.skipIf(!base)('every mushaf page, from the live data', () => {
  it('lays out each juz whole and in order, on its printed pages', async () => {
    const juz = await pool(range(30), 4, (j) => load(j));
    const verses = juz.reduce((n, vs) => n + vs.length, 0);
    expect(verses).toBe(6236);

    const problems = juz.flatMap((vs, i) => pageProblems(fixPageTurns(vs)).map((p) => `juz ${i + 1}: ${p}`));
    expect(problems).toEqual([]);

    // Read straight through, the juz cover pages 1–604 with none missing or out of order.
    const all = fixPageTurns(juz.flat());
    expect(pageProblems(all)).toEqual([]);
    expect(new Set(pagesOf(all)).size).toBe(MUSHAF_PAGES);

    // Each juz starts on its page in the table the reader uses for progress.
    juz.forEach((vs, i) => expect(pagesOf(fixPageTurns(vs))[0], `juz ${i + 1} start`).toBe(JUZ_START[i]));
  }, 600_000);

  it('lays out each hizb on the pages the reader expects', async () => {
    const hizb = await pool(range(60), 4, (h) => load(Math.ceil(h / 2), h));
    hizb.forEach((vs, i) => {
      const fixed = fixPageTurns(vs);
      const pages = pagesOf(fixed);
      expect(pageProblems(fixed), `hizb ${i + 1}`).toEqual([]);
      expect([pages[0], pages.at(-1)], `hizb ${i + 1} pages`).toEqual(HIZB_PAGES[i]);
    });
  }, 600_000);
});
