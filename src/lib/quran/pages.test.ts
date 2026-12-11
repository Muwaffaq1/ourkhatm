import { describe, expect, it } from 'vitest';
import { fixPageTurns, pageProblems, type PlacedVerse } from './pages';

/** A verse as the Quran Foundation returns it: runs of [page, line, words on that line]. */
const verse = (key: string, ...runs: [page: number, line: number, count: number][]): PlacedVerse => ({
  key,
  page: runs[0][0],
  words: runs.flatMap(([page, line, count]) => Array.from({ length: count }, () => ({ page, line }))),
});

/** Where each verse starts and ends after the fix: "page:line". */
const spans = (vs: PlacedVerse[]) =>
  Object.fromEntries(vs.map((v) => [v.key, `${v.words![0].page}:${v.words![0].line}–${v.words!.at(-1)!.page}:${v.words!.at(-1)!.line}`]));

// Real data, as the API returns it, around the page turns that broke the page view.

// End of page 591 tagged as 592: Al-A'la 11–15 vanished (reported by a tester).
const alAla = [
  verse('87:9', [591, 13, 5]),
  verse('87:10', [591, 13, 4]),
  verse('87:11', [592, 14, 3]),
  verse('87:12', [592, 14, 5]),
  verse('87:13', [592, 14, 3], [592, 15, 4]),
  verse('87:14', [592, 15, 5]),
  verse('87:15', [592, 15, 5]),
  verse('87:16', [592, 1, 5]),
];

// Start of page 121 tagged as 120.
const alMaidah = [
  verse('5:75', [120, 11, 10], [120, 12, 6], [120, 13, 8], [120, 14, 2]),
  verse('5:76', [120, 14, 7], [120, 15, 10]),
  verse('5:77', [120, 1, 9], [120, 2, 9], [120, 3, 6]),
  verse('5:78', [121, 3, 2], [121, 4, 8], [121, 5, 8]),
];

// A correct page turn into a new surah, whose text starts on line 3 after its heading.
const pageTurnIntoSurah = [
  verse('86:17', [591, 7, 4]),
  verse('87:1', [591, 10, 4]),
  verse('87:16', [592, 1, 5]),
];

describe('fixPageTurns', () => {
  it('keeps the end of a page on that page (Al-A\'la 11–15 on page 591)', () => {
    const fixed = fixPageTurns(alAla);
    expect(spans(fixed)).toMatchObject({
      '87:10': '591:13–591:13',
      '87:11': '591:14–591:14',
      '87:13': '591:14–591:15',
      '87:15': '591:15–591:15',
      '87:16': '592:1–592:1',
    });
    expect(fixed.find((v) => v.key === '87:11')!.page).toBe(591);
  });

  it('moves the start of a page onto that page (5:77 opens page 121)', () => {
    const fixed = fixPageTurns(alMaidah);
    expect(spans(fixed)).toMatchObject({
      '5:76': '120:14–120:15',
      '5:77': '121:1–121:3',
      '5:78': '121:3–121:5',
    });
  });

  it('leaves data that is already right untouched', () => {
    const fixed = fixPageTurns(pageTurnIntoSurah);
    fixed.forEach((v, i) => expect(v).toBe(pageTurnIntoSurah[i]));
  });

  it('starts on the first word\'s page, so a reading can begin mid-Qur\'an', () => {
    expect(fixPageTurns([verse('87:16', [592, 1, 5])])[0].words![0].page).toBe(592);
  });

  it('skips verses without word data', () => {
    const bare: PlacedVerse = { key: '1:1', page: 1 };
    expect(fixPageTurns([bare, ...alAla])[0]).toBe(bare);
    expect(pageProblems(fixPageTurns([bare, ...alAla]))).toEqual([]);
  });

  it('keeps any other fields on the verse and its words', () => {
    const rich = [{ key: '87:10', text: 'x', page: 591, words: [{ page: 591, line: 13, t: 'a' }] },
      { key: '87:11', text: 'y', page: 592, words: [{ page: 592, line: 14, t: 'b' }] }];
    const [, after] = fixPageTurns(rich);
    expect(after).toMatchObject({ text: 'y', page: 591, words: [{ page: 591, line: 14, t: 'b' }] });
  });
});

describe('pageProblems', () => {
  it('flags the broken data as it comes from the API', () => {
    expect(pageProblems(alAla)).toEqual([expect.stringContaining('87:16 (page 592, line 1) comes before 87:15')]);
    expect(pageProblems(alMaidah)).toEqual([expect.stringContaining('5:77 (page 120, line 1) comes before 5:76')]);
  });

  it('passes the same data once fixed', () => {
    expect(pageProblems(fixPageTurns(alAla))).toEqual([]);
    expect(pageProblems(fixPageTurns(alMaidah))).toEqual([]);
    expect(pageProblems(pageTurnIntoSurah)).toEqual([]);
  });

  it('flags a skipped page and lines off the page', () => {
    expect(pageProblems([verse('1:1', [1, 2, 1]), verse('2:1', [3, 2, 1])])).toEqual(['page 2 is missing between 1:1 and 2:1']);
    expect(pageProblems([verse('1:1', [1, 16, 1])])).toEqual(['1:1: line 16 is off the page']);
  });
});
