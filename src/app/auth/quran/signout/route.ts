import type { NextRequest } from 'next/server';
import { signOut } from '@/lib/quran/qid';
import { noStore, sameOrigin } from '@/lib/quran/qid-http';

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return Response.json({ error: 'FORBIDDEN' }, { status: 403 });
  await signOut();
  return Response.json({ ok: true }, { headers: noStore });
}
