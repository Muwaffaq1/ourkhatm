import { NextResponse, type NextRequest } from 'next/server';
import { siteOrigin } from '@/lib/quran/qid-http';

/** Short-lived cookie that carries the handover code to the browser (read by HandoverFinisher). */
const HANDOVER_COOKIE = 'ok_handover';

/**
 * Arrival from the old address with a one-time recovery code. The code goes into a short-lived
 * cookie rather than the page address, and the browser redeems it as soon as the page loads
 * (see HandoverFinisher), so it never shows in the address bar, history or analytics.
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const asked = params.get('next') ?? '/';
  const next = asked.startsWith('/') && !asked.startsWith('//') && !asked.startsWith('/\\') ? asked : '/';
  const response = NextResponse.redirect(new URL(next, siteOrigin(req)), 303);
  response.headers.set('Cache-Control', 'private, no-store');
  const code = params.get('code');
  if (code && /^[A-Z0-9-]{16,19}$/.test(code)) {
    response.cookies.set(HANDOVER_COOKIE, code, { path: '/', maxAge: 600, sameSite: 'lax', secure: true });
  }
  return response;
}
