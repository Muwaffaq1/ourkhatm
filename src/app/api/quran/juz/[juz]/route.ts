import type { NextRequest } from 'next/server';
import { chapters, hizbVerses, juzPage } from '@/lib/quran/qf';

export async function GET(req: NextRequest, ctx: RouteContext<'/api/quran/juz/[juz]'>) {
  const juz = Number((await ctx.params).juz);
  const page = Number(req.nextUrl.searchParams.get('page') ?? '1');
  if (!Number.isInteger(juz) || juz < 1 || juz > 30) return Response.json({ error: 'JUZ_NOT_FOUND' }, { status: 404 });
  if (!Number.isInteger(page) || page < 1) return Response.json({ error: 'INVALID_PAGE' }, { status: 400 });
  // ?hizb=N loads one hizb, which must be one of the two halves of this juz.
  const hizbParam = req.nextUrl.searchParams.get('hizb');
  const hizb = hizbParam ? Number(hizbParam) : null;
  if (hizb !== null && (!Number.isInteger(hizb) || Math.ceil(hizb / 2) !== juz)) return Response.json({ error: 'HIZB_NOT_FOUND' }, { status: 404 });
  try {
    const [data, all] = await Promise.all([hizb ? hizbVerses(hizb) : juzPage(juz, page), chapters()]);
    const used = new Set(data.verses.map((v) => v.chapter));
    return Response.json(
      { juz, hizb, ...data, chapters: all.filter((c) => used.has(c.id)) },
      { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } },
    );
  } catch {
    return Response.json({ error: 'QURAN_UNAVAILABLE' }, { status: 502 });
  }
}
