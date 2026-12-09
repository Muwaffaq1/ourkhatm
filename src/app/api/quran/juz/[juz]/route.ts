import type { NextRequest } from 'next/server';
import { chapters, juzPage } from '@/lib/quran/qf';

export async function GET(req: NextRequest, ctx: RouteContext<'/api/quran/juz/[juz]'>) {
  const juz = Number((await ctx.params).juz);
  const page = Number(req.nextUrl.searchParams.get('page') ?? '1');
  if (!Number.isInteger(juz) || juz < 1 || juz > 30) return Response.json({ error: 'JUZ_NOT_FOUND' }, { status: 404 });
  if (!Number.isInteger(page) || page < 1) return Response.json({ error: 'INVALID_PAGE' }, { status: 400 });
  try {
    const [data, all] = await Promise.all([juzPage(juz, page), chapters()]);
    const used = new Set(data.verses.map((v) => v.chapter));
    return Response.json(
      { juz, ...data, chapters: all.filter((c) => used.has(c.id)) },
      { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } },
    );
  } catch {
    return Response.json({ error: 'QURAN_UNAVAILABLE' }, { status: 502 });
  }
}
