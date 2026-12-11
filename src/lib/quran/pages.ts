/**
 * Mushaf pages for the page view, worked out from the Quran Foundation's word data.
 *
 * That data gets the page wrong at some page turns, though never the line: the end of a
 * page can come back tagged with the next page (87:11–15 sit on lines 14–15 of page 591 but
 * say 592), and the start of a page with the one before (5:77 opens page 121 but says 120).
 * Left alone, those lines land on the wrong page, over that page's own lines, and the reader
 * loses them. So pages are counted from the lines instead: a reading starts on its first
 * word's page, and a new page begins whenever the line number goes back up the page.
 *
 * `scripts/check-mushaf-pages.mjs` runs this over the whole Qur'an; run it when the data
 * source or this code changes.
 */

export type PlacedWord = { page: number; line: number };
export type PlacedVerse<W extends PlacedWord = PlacedWord> = { key: string; page?: number; words?: W[] };

/** The 604-page Madani mushaf has 15 lines to a page. */
export const MUSHAF_PAGES = 604;
export const LINES_PER_PAGE = 15;

/** First page of each juz in the 604-page Madani mushaf (juz 30 ends on 604). */
export const JUZ_START = [1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582, 605];

/**
 * First and last mushaf page of each hizb, read from the Quran Foundation's verse data.
 * A hizb can start or end partway down a page, so neighbours can share one.
 */
export const HIZB_PAGES: [number, number][] = [
  [1, 11], [11, 21], [22, 31], [32, 41], [42, 51], [51, 62], [62, 72], [72, 81], [82, 92], [92, 101],
  [102, 112], [112, 121], [121, 131], [132, 141], [142, 150], [151, 161], [162, 172], [173, 181], [182, 192], [192, 201],
  [201, 211], [212, 221], [222, 231], [231, 241], [242, 251], [252, 261], [262, 272], [272, 281], [282, 292], [292, 301],
  [302, 312], [312, 321], [322, 331], [332, 341], [342, 351], [352, 361], [362, 371], [371, 381], [382, 391], [392, 401],
  [402, 413], [413, 421], [422, 431], [431, 441], [442, 451], [451, 461], [462, 471], [472, 481], [482, 491], [491, 502],
  [502, 513], [513, 521], [522, 531], [531, 541], [542, 552], [553, 561], [562, 571], [572, 581], [582, 591], [591, 604],
];

export function fixPageTurns<W extends PlacedWord, V extends PlacedVerse<W>>(verses: V[]): V[] {
  let prev: PlacedWord | null = null;
  return verses.map((v) => {
    if (!v.words?.length) return v;
    let changed = false;
    const words = v.words.map((w) => {
      const page: number = prev ? (w.line < prev.line ? prev.page + 1 : prev.page) : w.page;
      prev = { page, line: w.line };
      if (page === w.page) return w;
      changed = true;
      return { ...w, page };
    });
    return changed ? { ...v, words, page: words[0].page } : v;
  });
}

/**
 * What's wrong with a run of placed verses, if anything: words out of reading order, lines
 * off the page, or a page skipped. An empty list means every page reads straight through.
 */
export function pageProblems(verses: PlacedVerse[]): string[] {
  const problems: string[] = [];
  let prev: (PlacedWord & { key: string }) | null = null;
  for (const v of verses) {
    for (const w of v.words ?? []) {
      if (w.line < 1 || w.line > LINES_PER_PAGE) problems.push(`${v.key}: line ${w.line} is off the page`);
      if (w.page < 1 || w.page > MUSHAF_PAGES) problems.push(`${v.key}: page ${w.page} doesn't exist`);
      if (prev) {
        if (w.page < prev.page || (w.page === prev.page && w.line < prev.line)) {
          problems.push(`${v.key} (page ${w.page}, line ${w.line}) comes before ${prev.key} (page ${prev.page}, line ${prev.line})`);
        } else if (w.page > prev.page + 1) {
          problems.push(`page ${prev.page + 1} is missing between ${prev.key} and ${v.key}`);
        }
      }
      prev = { ...w, key: v.key };
    }
  }
  return problems;
}
