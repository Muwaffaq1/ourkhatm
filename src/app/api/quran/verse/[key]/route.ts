import { verseByKey } from '@/lib/quran/qf';

export async function GET(_req: Request, ctx: RouteContext<'/api/quran/verse/[key]'>) {
  const key = decodeURIComponent((await ctx.params).key);
  const m = /^(\d{1,3}):(\d{1,3})$/.exec(key);
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 114) return Response.json({ error: 'VERSE_NOT_FOUND' }, { status: 404 });
  try {
    return Response.json(await verseByKey(key), { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } });
  } catch {
    return Response.json({ error: 'QURAN_UNAVAILABLE' }, { status: 502 });
  }
}
