import type { NextRequest } from 'next/server';
import { enabled, lastRead, saveLastRead } from '@/lib/quran/qid';
import { apiError, noStore, sameOrigin } from '@/lib/quran/qid-http';

/** Where this reader last read, shared with Quran.com and other connected apps. */
export async function GET() {
  if (!enabled()) return Response.json({ error: 'NOT_ENABLED' }, { status: 404 });
  try {
    const at = await lastRead();
    return Response.json({ key: at ? `${at.chapter}:${at.verse}` : null }, { headers: noStore });
  } catch (e) { return apiError(e); }
}

/** { key: "2:142" } → save it as the latest reading position. */
export async function POST(req: NextRequest) {
  if (!enabled()) return Response.json({ error: 'NOT_ENABLED' }, { status: 404 });
  if (!sameOrigin(req)) return Response.json({ error: 'FORBIDDEN' }, { status: 403 });
  const m = /^(\d{1,3}):(\d{1,3})$/.exec(String(((await req.json().catch(() => ({}))) as { key?: string }).key ?? ''));
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 114 || Number(m[2]) < 1) return Response.json({ error: 'INVALID_VERSE' }, { status: 400 });
  try {
    await saveLastRead(Number(m[1]), Number(m[2]));
    return Response.json({ ok: true }, { headers: noStore });
  } catch (e) { return apiError(e); }
}
