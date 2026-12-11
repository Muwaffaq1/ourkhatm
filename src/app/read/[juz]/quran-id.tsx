'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { buttonClass, cn } from '@/components/ui';
import { Sheet } from '@/components/sheet';

/**
 * Quran ID in the reader: optional sign-in that lets a reader bookmark ayahs and keeps their
 * last-read place, both saved to their Quran Foundation account so Quran.com and other
 * connected apps see the same. All calls go through our own /api/me routes; the tokens stay
 * on the server.
 */
export type Me = { enabled: boolean; signedIn: boolean; name: string | null };
type VerseRef = { key: string; chapter: number; number: number };

const PENDING_KEY = 'ourkhatm:pending-bookmark';

export function signInHref() {
  return `/auth/quran/start?returnTo=${encodeURIComponent(location.pathname + location.search.replace(/([?&])signin=failed&?/, '$1').replace(/[?&]$/, ''))}`;
}

export function useQuranId(verses: VerseRef[]) {
  const [me, setMe] = useState<Me>({ enabled: false, signedIn: false, name: null });
  const [marks, setMarks] = useState<Map<string, string>>(new Map());   // verse key → bookmark id
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const [askFor, setAskFor] = useState<string | null>(null);           // a signed-out reader's tap, asking them to sign in

  useEffect(() => {
    fetch('/api/me').then((r) => r.json()).then((m: Me) => {
      setMe(m);
      // A sign-in that came back with an error: say so once, and tidy the address.
      const url = new URL(location.href);
      if (url.searchParams.get('signin') === 'failed') {
        setToast('Sign-in didn’t work. Please try again.');
        url.searchParams.delete('signin');
        history.replaceState(history.state, '', url);
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Which stretch of each surah is loaded, e.g. "2:142-252", to ask only for bookmarks there.
  const ranges = (() => {
    const by = new Map<number, [number, number]>();
    for (const v of verses) {
      const r = by.get(v.chapter);
      by.set(v.chapter, r ? [Math.min(r[0], v.number), Math.max(r[1], v.number)] : [v.number, v.number]);
    }
    return [...by].map(([c, [a, b]]) => `${c}:${a}-${b}`).join(',');
  })();

  const signedIn = me.enabled && me.signedIn;
  useEffect(() => {
    if (!signedIn || !ranges) return;
    let live = true;
    fetch(`/api/me/bookmarks?ranges=${ranges}`).then((r) => r.ok ? r.json() : Promise.reject(r.status)).then(
      (d: { bookmarks: { id: string; key: string }[] }) => { if (live) setMarks(new Map(d.bookmarks.map((b) => [b.key, b.id]))); },
      (status) => { if (live && status === 401) setMe((m) => ({ ...m, signedIn: false })); },
    );
    return () => { live = false; };
  }, [signedIn, ranges]);

  const toggle = useCallback(async (key: string) => {
    if (!signedIn) {
      setAskFor(key);
      return;
    }
    if (busy.has(key)) return;
    setBusy((s) => new Set(s).add(key));
    const id = marks.get(key);
    // Shown at once; put back if the save fails.
    setMarks((m) => { const n = new Map(m); if (id) n.delete(key); else n.set(key, 'pending'); return n; });
    try {
      const res = id && id !== 'pending'
        ? await fetch(`/api/me/bookmarks/${encodeURIComponent(id)}`, { method: 'DELETE' })
        : await fetch('/api/me/bookmarks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) });
      if (res.status === 401) { setMe((m) => ({ ...m, signedIn: false })); throw new Error('signed out'); }
      if (!res.ok) throw new Error(String(res.status));
      if (!id) {
        const b = (await res.json()) as { id: string };
        setMarks((m) => new Map(m).set(key, b.id));
      }
      setToast(id ? `Removed the bookmark on ${key}` : `Bookmarked ${key} in your Quran ID`);
    } catch {
      setMarks((m) => { const n = new Map(m); if (id) n.set(key, id); else n.delete(key); return n; });
      setToast(id ? 'Couldn’t remove that bookmark. Try again.' : 'Couldn’t save that bookmark. Try again.');
    } finally {
      setBusy((s) => { const n = new Set(s); n.delete(key); return n; });
    }
  }, [signedIn, busy, marks]);

  // The ayah a reader tapped before signing in gets bookmarked once they're back.
  const toggleRef = useRef(toggle);
  useEffect(() => { toggleRef.current = toggle; }, [toggle]);
  useEffect(() => {
    if (!signedIn || !ranges) return;
    let pending: string | null = null;
    try { pending = sessionStorage.getItem(PENDING_KEY); } catch { /* private mode */ }
    const m = pending ? /^(\d+):(\d+)$/.exec(pending) : null;
    const loaded = m && ranges.split(',').some((r) => { const [c, span] = r.split(':'); const [a, b] = span.split('-').map(Number); return Number(c) === Number(m[1]) && a <= Number(m[2]) && Number(m[2]) <= b; });
    if (!pending || !loaded) return;
    try { sessionStorage.removeItem(PENDING_KEY); } catch { /* private mode */ }
    toggleRef.current(pending);
  }, [signedIn, ranges]);

  const signOut = useCallback(async () => {
    await fetch('/auth/quran/signout', { method: 'POST' }).catch(() => {});
    setMe((m) => ({ ...m, signedIn: false, name: null }));
    setMarks(new Map());
    setToast('Signed out of Quran ID on this device');
  }, []);

  return { me, marks, busy, toggle, toast, askFor, closeAsk: () => setAskFor(null), signOut };
}

/**
 * Keeps the reader's place in their Quran ID as they read, so Quran.com and other apps can
 * pick it up: the ayah at the top of the screen, saved once it has stayed there a few seconds.
 */
export function useSyncLastRead(on: boolean, currentKey: string | null) {
  const saved = useRef<string | null>(null);
  useEffect(() => {
    if (!on || !currentKey || currentKey === saved.current) return;
    const t = setTimeout(() => {
      saved.current = currentKey;
      fetch('/api/me/last-read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: currentKey }) }).catch(() => {});
    }, 4000);
    return () => clearTimeout(t);
  }, [on, currentKey]);
}

/** Where the reader last read on any app, if it is a page of this part past its first. */
export function useRemoteResume(on: boolean, start: number, end: number, go: (page: number) => void) {
  const done = useRef(false);
  useEffect(() => {
    if (!on || done.current) return;
    done.current = true;
    (async () => {
      const r = await fetch('/api/me/last-read');
      if (!r.ok) return;
      const { key } = (await r.json()) as { key: string | null };
      if (!key) return;
      const v = await fetch(`/api/quran/verse/${key}?v=4`).then((x) => x.json()) as { page?: number };
      if (v.page && v.page > start && v.page <= end) go(v.page);
    })().catch(() => {});
  }, [on, start, end, go]);
}

export function BookmarkButton({ verseKey, on, busy, onToggle }: { verseKey: string; on: boolean; busy: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-pressed={on} aria-busy={busy}
      aria-label={on ? `Remove bookmark on ${verseKey}` : `Bookmark ${verseKey}`}
      className={cn('-my-2 -mr-2 grid size-10 shrink-0 place-items-center rounded-full transition-colors duration-150 hover:bg-paper-2', on ? 'text-ink' : 'text-ink-3 hover:text-ink')}>
      <svg viewBox="0 0 20 20" aria-hidden className="size-[18px]">
        <path d="M5.5 3.5h9a1 1 0 0 1 1 1v12.2a.5.5 0 0 1-.8.4L10 13.6l-4.7 3.5a.5.5 0 0 1-.8-.4V4.5a1 1 0 0 1 1-1Z"
          fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/** Asks a signed-out reader to sign in with Quran ID before their first bookmark. */
export function SignInSheet({ verseKey, onClose }: { verseKey: string | null; onClose: () => void }) {
  return (
    <Sheet open={!!verseKey} onOpenChange={(o) => !o && onClose()} title="Bookmark this ayah"
      description="Sign in with Quran ID, the free account behind Quran.com. Your bookmarks and your place go with you to Quran.com and other Quran apps.">
      <div className="flex flex-col gap-2 pb-6">
        <a href="#" onClick={(e) => {
          e.preventDefault();
          try { if (verseKey) sessionStorage.setItem(PENDING_KEY, verseKey); } catch { /* private mode */ }
          location.href = signInHref();
        }} className={buttonClass('primary', 'lg', 'w-full text-card')}>Sign in with Quran ID</a>
        <button type="button" onClick={onClose} className={buttonClass('ghost', 'lg', 'w-full')}>Not now</button>
      </div>
    </Sheet>
  );
}

/** The Quran ID part of reading settings. */
export function QuranIdSettings({ me, count, word, onSignOut }: { me: Me; count: number; word: string; onSignOut: () => void }) {
  if (!me.enabled) return null;
  return (
    <div className="rounded-2xl p-4 shadow-[0_0_0_1px_var(--color-line-2)]">
      <p className="text-[15px] font-medium">Quran ID</p>
      {me.signedIn ? (
        <>
          <p className="mt-1 text-[13px] leading-snug text-ink-3">
            {me.name ? `Signed in as ${me.name}. ` : 'Signed in. '}
            Your bookmarks{count ? ` (${count} in this ${word})` : ''} and your place are saved to your Quran ID, so Quran.com and other Quran apps see them too.
          </p>
          <button type="button" onClick={onSignOut} className={buttonClass('secondary', 'md', 'mt-3')}>Sign out</button>
        </>
      ) : (
        <>
          <p className="mt-1 text-[13px] leading-snug text-ink-3">Sign in to bookmark ayahs and keep your place across Quran.com and other Quran apps.</p>
          <a href="#" onClick={(e) => { e.preventDefault(); location.href = signInHref(); }} className={buttonClass('primary', 'md', 'mt-3 text-card')}>Sign in with Quran ID</a>
        </>
      )}
    </div>
  );
}

export function Toast({ text }: { text: string | null }) {
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[max(6.5rem,calc(env(safe-area-inset-bottom)+6rem))] z-40 flex justify-center px-4">
      {text && <p className="on-dark rounded-full bg-[#141414] px-4 py-2.5 text-[14px] text-white shadow-[0_12px_30px_-10px_rgb(0_0_0/0.5)]">{text}</p>}
    </div>
  );
}
