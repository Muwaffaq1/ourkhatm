import 'server-only';
import { cookies } from 'next/headers';

/**
 * Quran ID sign-in (OAuth2 Authorization Code + PKCE, confidential client) and the signed-in
 * User APIs (bookmarks, reading sessions). Tokens never reach the browser: they live in an
 * encrypted, httpOnly session cookie and every User API call goes through our own routes.
 *
 * Optional for readers. Hidden unless QF_USER_APIS=on, so the app works without it.
 * QF_AUTH_ENV picks pre-live or production for sign-in and User APIs; it defaults to QF_ENV.
 */
const ENV = (process.env.QF_AUTH_ENV ?? process.env.QF_ENV) === 'prelive' ? 'prelive' : 'production';
const AUTH_URL = ENV === 'prelive' ? 'https://prelive-oauth2.quran.foundation' : 'https://oauth2.quran.foundation';
const API_URL = ENV === 'prelive' ? 'https://apis-prelive.quran.foundation' : 'https://apis.quran.foundation';
// collection: Quran ID files ayah bookmarks under Favorites, and only the collection endpoint takes them out again.
export const SCOPES = 'openid offline_access bookmark collection reading_session';
/** KFGQPC Hafs, the script the reader shows. */
export const MUSHAF_ID = 5;

const clientId = () => process.env.QF_AUTH_CLIENT_ID ?? process.env.QF_CLIENT_ID ?? '';
const clientSecret = () => process.env.QF_AUTH_CLIENT_SECRET ?? process.env.QF_CLIENT_SECRET ?? '';

export function enabled() {
  return process.env.QF_USER_APIS === 'on' && !!clientId() && !!clientSecret() && (process.env.QID_SESSION_SECRET ?? '').length >= 32;
}

/* ---------- Encrypted cookies (AES-GCM, key derived from QID_SESSION_SECRET) ---------- */

const SESSION = 'qid';
const PENDING = 'qid_pending';
const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

let keyPromise: Promise<CryptoKey> | undefined;
function key() {
  keyPromise ??= crypto.subtle.digest('SHA-256', enc.encode(`ourkhatm-qid:${process.env.QID_SESSION_SECRET}`))
    .then((raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']));
  return keyPromise;
}
async function seal(data: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), enc.encode(JSON.stringify(data))));
  return `${b64u(iv)}.${b64u(ct)}`;
}
async function open<T>(value: string | undefined): Promise<T | null> {
  if (!value) return null;
  try {
    const [iv, ct] = value.split('.');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, await key(), unb64u(ct));
    return JSON.parse(dec.decode(pt)) as T;
  } catch { return null; }
}

const cookieOpts = (maxAge: number) => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/', maxAge });

/* ---------- Sign-in ---------- */

type Pending = { state: string; verifier: string; nonce: string; redirectUri: string; returnTo: string };
export type Session = { accessToken: string; refreshToken?: string; expiresAt: number; name?: string };

const random = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));

/** Only same-site paths are allowed as a place to come back to. */
export function safeReturnTo(v: string | null) {
  return v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') ? v : '/';
}

/** Builds the Quran ID sign-in URL and remembers state, nonce and the PKCE verifier. */
export async function startSignIn(origin: string, returnTo: string) {
  const verifier = random(48);
  const challenge = b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(verifier))));
  const pending: Pending = { state: random(), verifier, nonce: random(), redirectUri: `${origin}/auth/quran/callback`, returnTo };
  (await cookies()).set(PENDING, await seal(pending), cookieOpts(600));
  const p = new URLSearchParams({
    response_type: 'code', client_id: clientId(), redirect_uri: pending.redirectUri, scope: SCOPES,
    state: pending.state, nonce: pending.nonce, code_challenge: challenge, code_challenge_method: 'S256',
  });
  return `${AUTH_URL}/oauth2/auth?${p}`;
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch(`${AUTH_URL}/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${clientId()}:${clientSecret()}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Quran ID token request failed (${res.status})`);
  return res.json() as Promise<{ access_token: string; refresh_token?: string; expires_in: number; id_token?: string }>;
}

/** The display name from the ID token. The token came straight from the token endpoint over TLS, so it is only decoded here. */
function nameFrom(idToken: string | undefined, nonce: string) {
  if (!idToken) return undefined;
  try {
    const claims = JSON.parse(dec.decode(unb64u(idToken.split('.')[1]))) as { nonce?: string; name?: string; given_name?: string; first_name?: string };
    if (claims.nonce !== nonce) throw new Error('Quran ID nonce mismatch');
    return claims.given_name ?? claims.first_name ?? claims.name?.split(' ')[0];
  } catch (e) {
    if (e instanceof Error && e.message.includes('nonce')) throw e;
    return undefined;
  }
}

/**
 * Finishes sign-in from the callback's query. Returns where to send the person next.
 * Pressing Cancel on Quran ID (access_denied) quietly returns them, still signed out.
 */
export async function finishSignIn(q: URLSearchParams): Promise<{ to: string; failed?: boolean }> {
  const jar = await cookies();
  const pending = await open<Pending>(jar.get(PENDING)?.value);
  jar.delete(PENDING);
  if (!pending || !q.get('state') || q.get('state') !== pending.state) return { to: '/', failed: true };
  const error = q.get('error');
  if (error === 'access_denied') return { to: pending.returnTo };
  if (error) { console.warn('Quran ID sign-in error:', error, q.get('error_description')); return { to: pending.returnTo, failed: true }; }
  const code = q.get('code');
  if (!code) return { to: pending.returnTo, failed: true };
  try {
    const t = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: pending.redirectUri, code_verifier: pending.verifier });
    await saveSession({ accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000, name: nameFrom(t.id_token, pending.nonce) });
    return { to: pending.returnTo };
  } catch (e) {
    console.warn('Quran ID sign-in failed:', e instanceof Error ? e.message : 'unknown');
    return { to: pending.returnTo, failed: true };
  }
}

async function saveSession(s: Session) {
  (await cookies()).set(SESSION, await seal(s), cookieOpts(60 * 60 * 24 * 60));
}

export async function getSession() {
  return open<Session>((await cookies()).get(SESSION)?.value);
}

export async function signOut() {
  const jar = await cookies();
  const s = await open<Session>(jar.get(SESSION)?.value);
  jar.delete(SESSION);
  if (s?.refreshToken) {
    await fetch(`${AUTH_URL}/oauth2/revoke`, {
      method: 'POST',
      headers: { Authorization: `Basic ${btoa(`${clientId()}:${clientSecret()}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: s.refreshToken, token_type_hint: 'refresh_token' }),
    }).catch(() => {});
  }
}

/* ---------- User APIs ---------- */

export class SignedOut extends Error {}

/** A fresh session, refreshing the access token once it is near expiry. */
async function liveSession(force = false): Promise<Session> {
  const s = await getSession();
  if (!s) throw new SignedOut();
  if (!force && s.expiresAt > Date.now() + 60_000) return s;
  if (!s.refreshToken) { (await cookies()).delete(SESSION); throw new SignedOut(); }
  try {
    const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: s.refreshToken });
    const next = { ...s, accessToken: t.access_token, refreshToken: t.refresh_token ?? s.refreshToken, expiresAt: Date.now() + t.expires_in * 1000 };
    await saveSession(next);
    return next;
  } catch {
    (await cookies()).delete(SESSION);
    throw new SignedOut();
  }
}

/** Calls a signed-in User API endpoint; on 401 refreshes once and retries once. */
export async function userApi<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const call = (s: Session) => fetch(`${API_URL}/auth${path}`, {
    method: init.method ?? 'GET',
    headers: { 'x-auth-token': s.accessToken, 'x-client-id': clientId(), ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
  });
  let res = await call(await liveSession());
  if (res.status === 401) res = await call(await liveSession(true));
  if (res.status === 401) { (await cookies()).delete(SESSION); throw new SignedOut(); }
  if (!res.ok) {
    const detail = await res.json().then((j: { message?: unknown; type?: unknown }) => ` ${String(j.type ?? '')} ${JSON.stringify(j.message ?? '')}`.slice(0, 300)).catch(() => '');
    throw new Error(`User API ${init.method ?? 'GET'} ${path.split('?')[0]} failed (${res.status})${detail}`);
  }
  return res.json() as Promise<T>;
}

export type Bookmark = { id: string; key: number; verseNumber: number };

/** All of the person's ayah bookmarks (for the KFGQPC Hafs mushaf), up to 200, 20 a page. */
export async function ayahBookmarks(): Promise<Bookmark[]> {
  const out: Bookmark[] = [];
  let after: string | undefined;
  for (let i = 0; i < 10; i++) {
    const p = new URLSearchParams({ mushafId: String(MUSHAF_ID), type: 'ayah', first: '20', ...(after ? { after } : {}) });
    const r = await userApi<{ data: { id: string; type: string; key: number; verseNumber?: number | null; isReading?: boolean | null }[]; pagination?: { endCursor?: string; hasNextPage?: boolean } }>(`/v1/bookmarks?${p}`);
    for (const b of r.data) if (b.type === 'ayah' && b.verseNumber && !b.isReading) out.push({ id: b.id, key: b.key, verseNumber: b.verseNumber });
    if (!r.pagination?.hasNextPage || !r.pagination.endCursor) break;
    after = r.pagination.endCursor;
  }
  return out;
}

export async function addBookmark(chapter: number, verse: number): Promise<Bookmark> {
  const r = await userApi<{ data: { id: string; key: number; verseNumber: number } }>('/v1/bookmarks', {
    method: 'POST', body: { key: chapter, type: 'ayah', verseNumber: verse, mushafId: MUSHAF_ID },
  });
  return { id: r.data.id, key: r.data.key, verseNumber: r.data.verseNumber };
}

/**
 * Removes a bookmark. Quran ID keeps ayah bookmarks in Favorites, where the plain delete leaves
 * them, so take it out of Favorites (which deletes it once nothing else holds it), then delete
 * whatever standalone bookmark is left.
 */
export async function deleteBookmark(id: string) {
  const enc = encodeURIComponent(id);
  await userApi(`/v1/collections/__default__/bookmarks/${enc}`, { method: 'DELETE' }).catch((e) => { if (e instanceof SignedOut || !String(e).includes('(404)')) throw e; });
  await userApi(`/v1/bookmarks/${enc}`, { method: 'DELETE' }).catch((e) => { if (e instanceof SignedOut || !String(e).includes('(404)')) throw e; });
}

/** Where the person last read, as Quran.com and other connected apps see it. */
export async function lastRead(): Promise<{ chapter: number; verse: number } | null> {
  const r = await userApi<{ data: { chapterNumber: number; verseNumber: number }[] }>('/v1/reading-sessions?first=1');
  const s = r.data[0];
  return s ? { chapter: s.chapterNumber, verse: s.verseNumber } : null;
}

export async function saveLastRead(chapter: number, verse: number) {
  await userApi('/v1/reading-sessions', { method: 'POST', body: { chapterNumber: chapter, verseNumber: verse } });
}
