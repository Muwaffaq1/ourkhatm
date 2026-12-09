import 'server-only';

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
  arabic: string;     // Uthmani script
  translation: string;
};

type RawVerse = { verse_key: string; verse_number: number; text_uthmani: string; translations?: { text: string }[] };

/** Strip footnote markers and any markup from translation text. */
const plain = (html: string) =>
  html.replace(/<sup[^>]*>.*?<\/sup>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

export async function juzPage(juz: number, page = 1, translation = DEFAULT_TRANSLATION) {
  const data = await qf<{ verses: RawVerse[]; pagination: { current_page: number; total_pages: number; total_records: number } }>(
    `/verses/by_juz/${juz}?fields=text_uthmani&translations=${translation}&per_page=50&page=${page}`,
  );
  const verses: Verse[] = data.verses.map((v) => ({
    key: v.verse_key,
    chapter: Number(v.verse_key.split(':')[0]),
    number: v.verse_number,
    arabic: v.text_uthmani,
    translation: plain(v.translations?.[0]?.text ?? ''),
  }));
  return { verses, page: data.pagination.current_page, totalPages: data.pagination.total_pages, totalVerses: data.pagination.total_records };
}

export type Chapter = { id: number; nameSimple: string; nameArabic: string; translatedName: string; bismillahPre: boolean };

export async function chapters(): Promise<Chapter[]> {
  const data = await qf<{ chapters: { id: number; name_simple: string; name_arabic: string; bismillah_pre: boolean; translated_name: { name: string } }[] }>('/chapters');
  return data.chapters.map((c) => ({ id: c.id, nameSimple: c.name_simple, nameArabic: c.name_arabic, translatedName: c.translated_name.name, bismillahPre: c.bismillah_pre }));
}
