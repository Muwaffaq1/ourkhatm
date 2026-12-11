import { NextResponse, type NextRequest } from 'next/server';
import { enabled, safeReturnTo, startSignIn } from '@/lib/quran/qid';
import { siteOrigin } from '@/lib/quran/qid-http';

/** Sends the reader to Quran ID to sign in, then back to the page they were on. */
export async function GET(req: NextRequest) {
  const returnTo = safeReturnTo(req.nextUrl.searchParams.get('returnTo'));
  if (!enabled()) return NextResponse.redirect(new URL(returnTo, siteOrigin(req)));
  return NextResponse.redirect(await startSignIn(siteOrigin(req), returnTo));
}
