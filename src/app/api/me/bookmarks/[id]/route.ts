import type { NextRequest } from 'next/server';
import { deleteBookmark, enabled } from '@/lib/quran/qid';
import { apiError, noStore, sameOrigin } from '@/lib/quran/qid-http';

export async function DELETE(req: NextRequest, ctx: RouteContext<'/api/me/bookmarks/[id]'>) {
  if (!enabled()) return Response.json({ error: 'NOT_ENABLED' }, { status: 404 });
  if (!sameOrigin(req)) return Response.json({ error: 'FORBIDDEN' }, { status: 403 });
  const id = (await ctx.params).id;
  if (!/^[\w-]{1,64}$/.test(id)) return Response.json({ error: 'INVALID_ID' }, { status: 400 });
  try {
    await deleteBookmark(id);
    return Response.json({ ok: true }, { headers: noStore });
  } catch (e) { return apiError(e); }
}
