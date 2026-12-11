'use client';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { buttonClass, cn } from '@/components/ui';

/**
 * Bookmarks and Quran ID in the reader. Anyone can bookmark an ayah: signed out, it is kept on
 * this device. Signing in with Quran ID (optional) keeps bookmarks and the last-read place in
 * the reader's Quran Foundation account, so Quran.com and other connected apps see the same;
 * bookmarks made on the device before signing in are copied in. All Quran ID calls go through
 * our own /api/me routes; the tokens stay on the server.
 */
export type Me = { enabled: boolean; signedIn: boolean; name: string | null };
type VerseRef = { key: string; chapter: number; number: number };

const DEVICE_KEY = 'ourkhatm:bookmarks';
const HINT_KEY = 'ourkhatm:bookmark-hint';

/** Bookmarks kept on this device, as verse keys ("2:255"), shared by every open reader tab. */
const deviceStore = {
  listeners: new Set<() => void>(),
  get() { try { return localStorage.getItem(DEVICE_KEY) ?? '[]'; } catch { return '[]'; } },
  set(keys: string[]) {
    try { if (keys.length) localStorage.setItem(DEVICE_KEY, JSON.stringify(keys)); else localStorage.removeItem(DEVICE_KEY); } catch { /* private mode */ }
    deviceStore.listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    deviceStore.listeners.add(l);
    const onStorage = (e: StorageEvent) => { if (e.key === DEVICE_KEY) l(); };
    window.addEventListener('storage', onStorage);
    return () => { deviceStore.listeners.delete(l); window.removeEventListener('storage', onStorage); };
  },
};
const readDevice = (): string[] => { try { const v = JSON.parse(deviceStore.get()); return Array.isArray(v) ? v.filter((k) => typeof k === 'string') : []; } catch { return []; } };

export function signInHref() {
  return `/auth/quran/start?returnTo=${encodeURIComponent(location.pathname + location.search.replace(/([?&])signin=failed&?/, '$1').replace(/[?&]$/, ''))}`;
}

export function useQuranId(verses: VerseRef[]) {
  const [me, setMe] = useState<Me>({ enabled: false, signedIn: false, name: null });
  const [remote, setRemote] = useState<Map<string, string>>(new Map());  // verse key → Quran ID bookmark id
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const [synced, setSynced] = useState(0);                               // bumps after device bookmarks are copied in
  const deviceRaw = useSyncExternalStore(deviceStore.subscribe, deviceStore.get, () => '[]');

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
    const t = setTimeout(() => setToast(null), toast.length > 60 ? 7000 : 4000);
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

  // Once signed in, bookmarks saved on this device move into the reader's Quran ID.
  useEffect(() => {
    if (!signedIn) return;
    const keys = readDevice();
    if (!keys.length) return;
    let live = true;
    (async () => {
      const left: string[] = [];
      for (const key of keys) {
        const r = await fetch('/api/me/bookmarks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }).catch(() => null);
        if (!r?.ok) left.push(key);
      }
      deviceStore.set(left);
      const moved = keys.length - left.length;
      if (live && moved) { setSynced((n) => n + 1); setToast(`Added ${moved} bookmark${moved === 1 ? '' : 's'} from this device to your Quran ID`); }
    })();
    return () => { live = false; };
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn || !ranges) return;
    let live = true;
    fetch(`/api/me/bookmarks?ranges=${ranges}`).then((r) => r.ok ? r.json() : Promise.reject(r.status)).then(
      (d: { bookmarks: { id: string; key: string }[] }) => { if (live) setRemote(new Map(d.bookmarks.map((b) => [b.key, b.id]))); },
      (status) => { if (live && status === 401) setMe((m) => ({ ...m, signedIn: false })); },
    );
    return () => { live = false; };
  }, [signedIn, ranges, synced]);

  // What the reader sees: their Quran ID bookmarks when signed in, otherwise this device's.
  const marks = useMemo(() => {
    if (signedIn) return remote;
    let keys: string[] = [];
    try { const v = JSON.parse(deviceRaw); if (Array.isArray(v)) keys = v; } catch { /* corrupt: start empty */ }
    return new Map(keys.map((k) => [k, 'device']));
  }, [signedIn, remote, deviceRaw]);

  const toggle = useCallback(async (key: string) => {
    if (!signedIn) {
      const keys = readDevice();
      const on = keys.includes(key);
      deviceStore.set(on ? keys.filter((k) => k !== key) : [...keys, key]);
      let hinted = true;
      try { hinted = !!localStorage.getItem(HINT_KEY); if (!on && !hinted) localStorage.setItem(HINT_KEY, '1'); } catch { /* private mode */ }
      setToast(on ? `Removed the bookmark on ${key}`
        : !hinted && me.enabled ? `Bookmarked ${key} on this device. Sign in with Quran ID in settings to keep it everywhere.`
        : `Bookmarked ${key}`);
      return;
    }
    if (busy.has(key)) return;
    setBusy((s) => new Set(s).add(key));
    const id = remote.get(key);
    // Shown at once; put back if the save fails.
    setRemote((m) => { const n = new Map(m); if (id) n.delete(key); else n.set(key, 'pending'); return n; });
    try {
      const res = id && id !== 'pending'
        ? await fetch(`/api/me/bookmarks/${encodeURIComponent(id)}`, { method: 'DELETE' })
        : await fetch('/api/me/bookmarks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) });
      if (res.status === 401) { setMe((m) => ({ ...m, signedIn: false })); throw new Error('signed out'); }
      if (!res.ok) throw new Error(String(res.status));
      if (!id) {
        const b = (await res.json()) as { id: string };
        setRemote((m) => new Map(m).set(key, b.id));
      }
      setToast(id ? `Removed the bookmark on ${key}` : `Bookmarked ${key} in your Quran ID`);
    } catch {
      setRemote((m) => { const n = new Map(m); if (id) n.set(key, id); else n.delete(key); return n; });
      setToast(id ? 'Couldn’t remove that bookmark. Try again.' : 'Couldn’t save that bookmark. Try again.');
    } finally {
      setBusy((s) => { const n = new Set(s); n.delete(key); return n; });
    }
  }, [signedIn, busy, remote, me.enabled]);

  const signOut = useCallback(async () => {
    await fetch('/auth/quran/signout', { method: 'POST' }).catch(() => {});
    setMe((m) => ({ ...m, signedIn: false, name: null }));
    setRemote(new Map());
    setToast('Signed out of Quran ID on this device');
  }, []);

  return { me, marks, busy, toggle, toast, notify: setToast, signOut };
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
          <p className="mt-1 text-[13px] leading-snug text-ink-3">
            {count ? `Your ${count} bookmark${count === 1 ? '' : 's'} in this ${word} ${count === 1 ? 'is' : 'are'} saved on this device. ` : 'Bookmarks are saved on this device. '}
            Sign in to keep them and your place on every device, and on Quran.com and other Quran apps.
          </p>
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
