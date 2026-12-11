import { describe, expect, it } from 'vitest';
import { tajweedPieces } from './tajweed';

describe('tajweedPieces', () => {
  it('splits QF tajweed markup into text and rule pieces, dropping the end marker', () => {
    const html = 'هُ<tajweed class=idgham_ghunnah>دًى م</tajweed>ّ<tajweed class=qalaqah>ق</tajweed> <span class=end>٥</span>';
    expect(tajweedPieces(html)).toEqual([['هُ'], ['دًى م', 'idgham'], ['ّ'], ['ق', 'qalqalah']]);
  });
  it('keeps the text of unknown rules and tags, uncoloured', () => {
    expect(tajweedPieces('أ<tajweed class=something_new>ب</tajweed><b>ج</b>')).toEqual([['أبج']]);
  });
  it('drops the tatweel before a small alef, as the QPC text spells it', () => {
    expect(tajweedPieces('أُلَ<tajweed class=madda_obligatory>ـٰٓ</tajweed>ئِكَ')).toEqual([['أُ'], ['لَ\u0670\u0653', 'madd45'], ['ئِكَ']]);
    expect(tajweedPieces('غِشَـٰوَةٌ')).toEqual([['غِشَٰوَةٌ']]);
  });
  it('uses the QPC small alef and alef maksura where the tajweed text has stand-ins', () => {
    expect(tajweedPieces('صِّرَ<tajweed class=madda_normal>ٲ</tajweed>طَ')).toEqual([['صِّ'], ['رَٰ', 'madd2'], ['طَ']]);
    expect(tajweedPieces('فَسَوَّ\u066E\u0670هُنَّ')).toEqual([['فَسَوَّ\u0649\u0670هُنَّ']]);
  });
  it('returns undefined for missing text', () => {
    expect(tajweedPieces(undefined)).toBeUndefined();
    expect(tajweedPieces('')).toBeUndefined();
  });
});
