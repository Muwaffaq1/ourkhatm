import 'server-only';
import { tajweedPieces, type TajweedPiece } from './tajweed';

/**
 * Quran Foundation Content API client (server only: the client secret never reaches the browser).
 * Quran text must come from here, never from generated text (prd.md §18.5).
 */
const ENV = process.env.QF_ENV === 'prelive' ? 'prelive' : 'production';
const AUTH_URL = ENV === 'prelive' ? 'https://prelive-oauth2.quran.foundation' : 'https://oauth2.quran.foundation';
const API_URL = ENV === 'prelive' ? 'https://apis-prelive.quran.foundation' : 'https://apis.quran.foundation';
// Each scope must be requested by name; a bare "content" scope is rejected.
const SCOPES = 'content.quran.read content.translations.read content.audio.read';

/** Sahih International. */
export const DEFAULT_TRANSLATION = 20;

let cached: { token: string; expires: number } | undefined;

async function token(): Promise<string> {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const id = process.env.QF_CLIENT_ID, secret = process.env.QF_CLIENT_SECRET;
  if (!id || !secret) throw new Error('Quran Foundation credentials are not configured.');
  const res = await fetch(`${AUTH_URL}/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${id}:${secret}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: SCOPES }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Quran Foundation token request failed (${res.status}).`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return cached.token;
}

async function qf<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}/content/api/v4${path}`, {
    headers: { 'x-auth-token': await token(), 'x-client-id': process.env.QF_CLIENT_ID! },
    next: { revalidate: 86_400 },
  });
  if (!res.ok) throw new Error(`Quran Foundation request failed (${res.status}).`);
  return res.json() as Promise<T>;
}

export type Verse = {
  key: string;        // "78:1"
  chapter: number;
  number: number;
  arabic: string;     // Uthmani script, KFGQPC Hafs encoding (for the KFGQPC Hafs font)
  translation: string;
  page?: number;      // Madani mushaf page (1–604)
  words?: Word[];     // with their printed line, for the page view
  tajweed?: TajweedPiece[]; // the same ayah in Uthmani script, split by tajweed rule (QF text_uthmani_tajweed)
};

/** One word (or verse-end marker) and where it sits in the 15-line Madani mushaf. */
export type Word = { t: string; line: number; page: number; end: boolean; tj?: TajweedPiece[] };
type RawWord2 = { text_qpc_hafs: string; text_uthmani_tajweed?: string; line_number: number; page_number: number; char_type_name: string };

type RawVerse = { verse_key: string; verse_number: number; text_qpc_hafs: string; text_uthmani_tajweed?: string; page_number?: number; translations?: { text: string }[] };
type RawJuzVerse = RawVerse & { words?: RawWord2[]; hizb_number?: number };

/** Strip footnote markers and any markup from translation text. */
const plain = (html: string) =>
  html.replace(/<sup[^>]*>.*?<\/sup>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

type JuzResponse = { verses: RawJuzVerse[]; pagination: { current_page: number; total_pages: number; total_records: number } };

const juzUrl = (juz: number, page: number, translation: number) =>
  `/verses/by_juz/${juz}?fields=text_qpc_hafs,text_uthmani_tajweed,page_number,hizb_number&translations=${translation}&words=true&word_fields=text_qpc_hafs,text_uthmani_tajweed,line_number,page_number&per_page=50&page=${page}`;

/**
 * A word in its mushaf line. Words that carry a tajweed rule also keep their tajweed pieces (QF's
 * per-word text_uthmani_tajweed), so the page view can colour them; the rest stay plain QPC text.
 */
const toWord = (w: RawWord2): Word => {
  const tj = w.char_type_name === 'end' ? undefined : tajweedPieces(w.text_uthmani_tajweed);
  return { t: w.text_qpc_hafs, line: w.line_number, page: w.page_number, end: w.char_type_name === 'end', ...(tj?.some((p) => p[1]) ? { tj } : {}) };
};

const toVerse = (v: RawJuzVerse): Verse => ({
  key: v.verse_key,
  chapter: Number(v.verse_key.split(':')[0]),
  number: v.verse_number,
  arabic: stripEnd(v.text_qpc_hafs),
  translation: plain(v.translations?.[0]?.text ?? ''),
  page: v.page_number,
  words: (v.words ?? []).map(toWord),
  tajweed: tajweedPieces(v.text_uthmani_tajweed),
});

/**
 * One hizb (half a juz), whole. The API's by_hizb listing pages unreliably (it reports every
 * verse but returns only a few), so this reads the hizb's juz and keeps the hizb's verses.
 */
export async function hizbVerses(hizb: number, translation = DEFAULT_TRANSLATION) {
  const juz = Math.ceil(hizb / 2);
  const first = await qf<JuzResponse>(juzUrl(juz, 1, translation));
  const rest = await Promise.all(
    Array.from({ length: first.pagination.total_pages - 1 }, (_, i) => qf<JuzResponse>(juzUrl(juz, i + 2, translation))),
  );
  const verses = [first, ...rest].flatMap((d) => d.verses).filter((v) => v.hizb_number === hizb).map(toVerse);
  return { verses, page: 1, totalPages: 1, totalVerses: verses.length };
}

export async function juzPage(juz: number, page = 1, translation = DEFAULT_TRANSLATION) {
  const data = await qf<JuzResponse>(
    `/verses/by_juz/${juz}?fields=text_qpc_hafs,text_uthmani_tajweed,page_number&translations=${translation}&words=true&word_fields=text_qpc_hafs,text_uthmani_tajweed,line_number,page_number&per_page=50&page=${page}`,
  );
  const verses: Verse[] = data.verses.map((v) => ({
    key: v.verse_key,
    chapter: Number(v.verse_key.split(':')[0]),
    number: v.verse_number,
    arabic: stripEnd(v.text_qpc_hafs),
    translation: plain(v.translations?.[0]?.text ?? ''),
    page: v.page_number,
    words: (v.words ?? []).map(toWord),
    tajweed: tajweedPieces(v.text_uthmani_tajweed),
  }));
  return { verses, page: data.pagination.current_page, totalPages: data.pagination.total_pages, totalVerses: data.pagination.total_records };
}

export type Chapter = { id: number; nameSimple: string; nameArabic: string; translatedName: string; bismillahPre: boolean };

export async function chapters(): Promise<Chapter[]> {
  const data = await qf<{ chapters: { id: number; name_simple: string; name_arabic: string; bismillah_pre: boolean; translated_name: { name: string } }[] }>('/chapters');
  return data.chapters.map((c) => ({ id: c.id, nameSimple: c.name_simple, nameArabic: c.name_arabic, translatedName: c.translated_name.name, bismillahPre: c.bismillah_pre }));
}

/** The QPC text ends with the verse number; the reader draws its own marker. */
const stripEnd = (t: string) => t.replace(/\s*[\u0660-\u0669]+\s*$/, '');

export type VerseWithTransliteration = Verse & { transliteration: string };


type RawWord = { char_type_name: string; transliteration?: { text: string | null } };

/** One verse by key ("3:8"), with word-by-word transliteration joined into a line. */
export async function verseByKey(key: string, translation = DEFAULT_TRANSLATION): Promise<VerseWithTransliteration> {
  const data = await qf<{ verse: RawVerse & { words?: RawWord[] } }>(
    `/verses/by_key/${key}?fields=text_qpc_hafs,page_number&translations=${translation}&words=true&word_fields=text_qpc_hafs`,
  );
  const v = data.verse;
  return {
    key: v.verse_key,
    chapter: Number(v.verse_key.split(':')[0]),
    number: v.verse_number,
    arabic: stripEnd(v.text_qpc_hafs),
    translation: plain(v.translations?.[0]?.text ?? ''),
    page: v.page_number,
    transliteration: (v.words ?? []).filter((w) => w.char_type_name === 'word').map((w) => w.transliteration?.text ?? '').join(' ').trim(),
  };
}
