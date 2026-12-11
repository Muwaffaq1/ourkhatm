import { NextResponse, type NextRequest } from 'next/server';
import { enabled, finishSignIn } from '@/lib/quran/qid';
import { siteOrigin } from '@/lib/quran/qid-http';

export async function GET(req: NextRequest) {
  if (!enabled()) return NextResponse.redirect(new URL('/', siteOrigin(req)));
  const { to, failed } = await finishSignIn(req.nextUrl.searchParams);
  const url = new URL(to, siteOrigin(req));
  if (failed) url.searchParams.set('signin', 'failed');
  return NextResponse.redirect(url);
}
