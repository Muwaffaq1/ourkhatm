import type { NextRequest } from 'next/server';
import { addBookmark, ayahBookmarks, enabled } from '@/lib/quran/qid';
import { apiError, noStore, sameOrigin } from '@/lib/quran/qid-http';

const VERSE = /^(\d{1,3}):(\d{1,3})$/;

/** ?ranges=2:142-252,3:1-92 → the reader's ayah bookmarks in those stretches. */
export async function GET(req: NextRequest) {
  if (!enabled()) return Response.json({ error: 'NOT_ENABLED' }, { status: 404 });
  const ranges = (req.nextUrl.searchParams.get('ranges') ?? '').split(',').map((r) => /^(\d{1,3}):(\d{1,3})-(\d{1,3})$/.exec(r)).filter((m) => m !== null).map((m) => m.slice(1).map(Number));
  if (!ranges.length || ranges.length > 8) return Response.json({ error: 'INVALID_RANGES' }, { status: 400 });
  try {
    const inRange = (await ayahBookmarks()).filter((b) => ranges.some(([c, a, z]) => b.key === c && b.verseNumber >= a && b.verseNumber <= z));
    return Response.json({ bookmarks: inRange.map((b) => ({ id: b.id, key: `${b.key}:${b.verseNumber}` })) }, { headers: noStore });
  } catch (e) { return apiError(e); }
}

/** { key: "2:255" } → bookmark that ayah. */
export async function POST(req: NextRequest) {
  if (!enabled()) return Response.json({ error: 'NOT_ENABLED' }, { status: 404 });
  if (!sameOrigin(req)) return Response.json({ error: 'FORBIDDEN' }, { status: 403 });
  const m = VERSE.exec(String(((await req.json().catch(() => ({}))) as { key?: string }).key ?? ''));
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 114 || Number(m[2]) < 1) return Response.json({ error: 'INVALID_VERSE' }, { status: 400 });
  try {
    const b = await addBookmark(Number(m[1]), Number(m[2]));
    return Response.json({ id: b.id, key: `${b.key}:${b.verseNumber}` }, { headers: noStore });
  } catch (e) { return apiError(e); }
}
