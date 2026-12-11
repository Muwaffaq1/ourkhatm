import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/** The app's home. The old workers.dev address sends people here, circles and all. */
const HOME = 'https://ourkhatm.xyz';
const OLD_HOST = /\.workers\.dev$/;
/** Pages that read the participant's session, so it's kept fresh on them. */
const SESSION_PAGES = /^\/(create|join|circle|circles|recover|read)(\/|$)/;

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (OLD_HOST.test(request.nextUrl.hostname) && isPageVisit(request)) return moveHome(request, url, key);
  if (!SESSION_PAGES.test(request.nextUrl.pathname)) return NextResponse.next();

  // Keeps the participant's Supabase session fresh on every circle request.
  let response = NextResponse.next({ request });
  response.headers.set('Cache-Control', 'private, no-store');
  if (!url || !key) return response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        response.headers.set('Cache-Control', 'private, no-store');
        for (const { name, value, options } of values) response.cookies.set(name, value, options);
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

/** Only whole-page visits move; requests from a page that's already open keep working where they are. */
function isPageVisit(request: NextRequest) {
  if (request.method !== 'GET') return false;
  const mode = request.headers.get('sec-fetch-mode');
  return mode ? mode === 'navigate' : !!request.headers.get('accept')?.includes('text/html');
}

/**
 * Sign-in is remembered per address, so someone who joined circles on the old address would
 * arrive at the new one as a stranger. If they're in any circles, make them a one-time recovery
 * code (the same kind /recover uses) and let the new address redeem it. Their session here is
 * left alone, so if anything fails they simply get another try on their next visit.
 */
async function moveHome(request: NextRequest, url?: string, key?: string) {
  const next = request.nextUrl.pathname + request.nextUrl.search;
  let target = new URL(next, HOME);
  const refreshed: { name: string; value: string; options: object }[] = [];
  if (url && key && request.cookies.getAll().some((c) => c.name.startsWith('sb-'))) {
    try {
      const supabase = createServerClient(url, key, {
        cookies: { getAll: () => request.cookies.getAll(), setAll: (values) => { refreshed.push(...values); } },
      });
      const { data } = await supabase.auth.getClaims();
      const me = data?.claims?.sub;
      if (me) {
        const { data: inAny } = await supabase.from('circle_members').select('id').eq('user_id', me).limit(1);
        if (inAny?.length) {
          const { data: code, error } = await supabase.rpc('create_recovery_code');
          if (!error && typeof code === 'string') {
            target = new URL('/auth/handover', HOME);
            target.searchParams.set('code', code);
            target.searchParams.set('next', next);
          }
        }
      }
    } catch {
      // Move them anyway; their circles stay safe here for the next try.
    }
  }
  const response = NextResponse.redirect(target, 307);
  response.headers.set('Cache-Control', 'private, no-store');
  for (const { name, value, options } of refreshed) response.cookies.set(name, value, options);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|ingest|api|.*\\.(?:png|jpg|jpeg|svg|ico|webp|js|css|txt|xml|json|webmanifest|woff2?)$).*)'],
};
