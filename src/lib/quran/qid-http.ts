import 'server-only';
import type { NextRequest } from 'next/server';
import { SignedOut } from './qid';

/** The site's own origin, as the browser sees it; local dev is known to Quran ID as localhost. */
export function siteOrigin(req: NextRequest) {
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? req.nextUrl.host;
  const proto = req.headers.get('x-forwarded-proto') ?? req.nextUrl.protocol.replace(':', '');
  return `${proto}://${host}`.replace(/:\/\/(127\.0\.0\.1|0\.0\.0\.0)(?=[:/]|$)/, '://localhost');
}

/** Changes only come from our own pages. */
export function sameOrigin(req: NextRequest) {
  const o = req.headers.get('origin');
  return !o || o === siteOrigin(req) || o === `${req.nextUrl.protocol}//${req.headers.get('host')}`;
}

/** Turns a User API failure into a small JSON error the reader understands. */
export function apiError(e: unknown) {
  if (e instanceof SignedOut) return Response.json({ error: 'SIGNED_OUT' }, { status: 401 });
  console.warn(e instanceof Error ? e.message : 'User API failed');
  return Response.json({ error: 'QURAN_ID_UNAVAILABLE' }, { status: 502 });
}

export const noStore = { 'Cache-Control': 'private, no-store' };
