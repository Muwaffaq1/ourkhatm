'use client';
import { Fragment, use, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { track } from '@/lib/analytics';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BandArt } from '@/components/band-art';
import { Button, Medal, Spinner, buttonClass, cn } from '@/components/ui';
import { Sheet } from '@/components/sheet';
import { JUZ_NAMES, partPlace, tileStyle } from '@/lib/juz';
import { fixPageTurns, HIZB_PAGES, JUZ_START } from '@/lib/quran/pages';
import { ruleAt, TajweedKey, TajweedText } from './tajweed';
import { useTheme } from '@/lib/theme';
import { ThemePicker } from '@/components/theme-picker';
import type { TajweedPiece } from '@/lib/quran/tajweed';
import { BookmarkButton, QuranIdSettings, Toast, useQuranId, useRemoteResume, useSyncLastRead } from './quran-id';

type Word = { t: string; line: number; page: number; end: boolean; tj?: TajweedPiece[] };
type Verse = { key: string; chapter: number; number: number; arabic: string; translation: string; page?: number; words?: Word[]; tajweed?: TajweedPiece[] };
type Chapter = { id: number; nameSimple: string; nameArabic: string; translatedName: string; bismillahPre: boolean };
type Page = { verses: Verse[]; page: number; totalPages: number; totalVerses: number; chapters: Chapter[] };

const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const SIZES = [24, 28, 32, 38];

type Theme = 'light' | 'sepia' | 'night';
// tajweedColours replaced an earlier tajweed flag that defaulted to off, so readers get colours on by default.
type Prefs = { size: number; translation: boolean; tajweedColours: boolean; view: 'verse' | 'page'; theme: Theme };
const PREFS_KEY = 'ourkhatm:reader';
const DEFAULT_PREFS = '{"size":1,"translation":true,"tajweedColours":true,"view":"verse","theme":"light"}';

/**
 * Page colours for reading. Each re-points the app's colour tokens inside the reader, so every
 * surface, line and text colour follows; the dark header band and the silver stay as they are.
 * Default changes nothing, so it follows the app: light in light mode, dark in dark mode.
 */
const THEMES: Record<Theme, { label: string; vars: Record<string, string> }> = {
  light: { label: 'Default', vars: {} },
  sepia: {
    label: 'Sepia',
    vars: {
      '--color-paper': '#f4ecdd', '--color-paper-2': '#ebe0cb', '--color-card': '#faf4e8',
      '--color-ink': '#2b2318', '--color-ink-2': '#5e5141', '--color-ink-3': '#8d7f6a',
      '--color-line': '#e6dac3', '--color-line-2': '#d8c9ad',
      '--color-on-ink': '#faf4e8', '--color-ink-hover': '#3d3326',
    },
  },
  night: {
    label: 'Night',
    vars: {
      '--color-paper': '#0e0e0e', '--color-paper-2': '#1f1f1f', '--color-card': '#171717',
      '--color-ink': '#ecebe7', '--color-ink-2': '#b3b1ab', '--color-ink-3': '#85837d',
      '--color-line': '#262626', '--color-line-2': '#343434',
      '--color-on-ink': '#141414', '--color-ink-hover': '#d6d5d1',
      '--shadow-card': '0 0 0 1px rgb(255 255 255 / 0.06)', '--shadow-pop': '0 0 0 1px rgb(255 255 255 / 0.08), 0 12px 32px -12px rgb(0 0 0 / 0.6)',
    },
  },
};

/** What's being read: a whole juz, or one hizb of it. Pages are the mushaf pages it spans. */
type Part = { juz: number; hizb: number | null; start: number; end: number; key: string; word: 'juz' | 'hizb' };

function partOf(juz: number, hizb: number | null): Part | null {
  if (!Number.isInteger(juz) || juz < 1 || juz > 30) return null;
  if (hizb !== null) {
    if (!Number.isInteger(hizb) || Math.ceil(hizb / 2) !== juz) return null;
    const [start, end] = HIZB_PAGES[hizb - 1];
    return { juz, hizb, start, end, key: `h${hizb}`, word: 'hizb' };
  }
  return { juz, hizb: null, start: JUZ_START[juz - 1], end: JUZ_START[juz] - 1, key: String(juz), word: 'juz' };
}
const listeners = new Set<() => void>();
const prefsStore = {
  subscribe(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn); },
  get() { try { return localStorage.getItem(PREFS_KEY) ?? DEFAULT_PREFS; } catch { return DEFAULT_PREFS; } },
  set(p: Prefs) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* private mode */ } listeners.forEach((l) => l()); },
};

/** Reading preferences live in localStorage; the server renders the defaults. */
function usePrefs() {
  const raw = useSyncExternalStore(prefsStore.subscribe, prefsStore.get, () => DEFAULT_PREFS);
  const prefs: Prefs = { ...JSON.parse(DEFAULT_PREFS), ...JSON.parse(raw) };
  return [prefs, (p: Partial<Prefs>) => prefsStore.set({ ...prefs, ...p })] as const;
}

async function fetchPage(juz: number, page: number, hizb: number | null): Promise<Page> {
  // v8: words also carry their tajweed pieces (for the page view); the version skips copies cached before that.
  const res = await fetch(`/api/quran/juz/${juz}?page=${page}${hizb ? `&hizb=${hizb}` : ''}&v=8`);
  if (!res.ok) throw new Error(`Juz request failed (${res.status})`);
  return res.json();
}

export function Reader({ params }: { params: Promise<{ juz: string }> }) {
  const n = Number(use(params).juz);
  const search = useSearchParams();
  const circle = search.get('circle');
  const hizbParam = search.get('hizb');
  const hizb = hizbParam ? Number(hizbParam) : null;
  const part = partOf(n, hizb);
  const range = part ?? { start: 1, end: 1, key: 'none' };
  const [pages, setPages] = useState<Page[]>([]);
  const [status, setStatus] = useState<'loading' | 'idle' | 'error' | 'done'>('loading');
  const [bismillah, setBismillah] = useState<string>();
  const [prefs, setPrefs] = usePrefs();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const chrome = useImmersive();
  const theme = THEMES[prefs.theme] ?? THEMES.light;
  // Tajweed colours are tuned per page: Default reads as Night when the app is dark.
  const appTheme = useTheme();
  const page = prefs.theme === 'light' && appTheme === 'dark' ? 'night' : prefs.theme;
  const progress = useReadingProgress(range.start, range.end);

  // Overscroll and the area behind the page follow the page colour while reading.
  useEffect(() => {
    const html = document.documentElement, before = html.style.background;
    html.style.background = theme.vars['--color-paper'] ?? '';
    return () => { html.style.background = before; };
  }, [theme]);
  const sentinel = useRef<HTMLDivElement>(null);


  // Callers set status to 'loading' first; the first page starts in that state.
  const loadPage = useCallback((page: number) =>
    fetchPage(n, page, hizb).then(
      (data) => {
        setPages((prev) => (prev.some((p) => p.page === data.page) ? prev : [...prev, data]));
        setStatus(data.page >= data.totalPages ? 'done' : 'idle');
      },
      () => setStatus('error'),
    ), [n, hizb, setStatus]);

  useEffect(() => { loadPage(1); }, [loadPage]);
  const next = pages.length ? pages[pages.length - 1].page + 1 : 1;

  // Switching views keeps your place: the page you were on, at the top of the screen.
  // Page view opens straight onto that page, filling the screen, with the bars tucked away.
  const view = prefs.view;
  const switchView = (v: Prefs['view']) => {
    const at = progress.page || range.start;
    setPrefs({ view: v });
    track('reading_view_changed', { view: v });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      landOn(document.querySelector(`[data-page="${at}"]`) ? at : Number(document.querySelector<HTMLElement>('[data-page]')?.dataset.page ?? 0), 0);
      if (v === 'page') chrome.hide();
    }));
  };

  // Page view reads like a book: each page settles to fill the screen.
  useEffect(() => {
    if (prefs.view !== 'page') return;
    const html = document.documentElement;
    html.style.scrollSnapType = 'y proximity';
    return () => { html.style.scrollSnapType = ''; };
  }, [prefs.view]);

  const resume = useResume(range.key, range.start, range.end, progress.page);
  // Once per reading opened (not on every re-render).
  useEffect(() => {
    if (part) track('reading_opened', { split_by: part.word, part: part.hizb ?? part.juz, from_circle: !!circle });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, hizb]);
  // The route's metadata only knows the juz; a hizb reading names itself in the tab.
  useEffect(() => { if (hizb) document.title = `Read hizb ${hizb} · ourkhatm`; }, [hizb]);
  const { target: resumeTarget, arrived } = resume;
  const hideChrome = chrome.hide;
  // Load forward until the saved page exists, then land on it.
  useEffect(() => {
    if (!resumeTarget || !pages.length) return;
    const id = requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-page="${resumeTarget}"]`);
      if (el) {
        landOn(resumeTarget, view === 'page' ? 0 : 8);
        hideChrome();
        arrived();
      } else if (status === 'idle') { setStatus('loading'); loadPage(next); }
      else if (status === 'done' || status === 'error') arrived();
    });
    return () => cancelAnimationFrame(id);
  }, [resumeTarget, pages.length, status, next, view, loadPage, hideChrome, arrived]);

  // The basmala shown above surahs comes from the API too (Qur’an 1:1), never typed by hand.
  useEffect(() => {
    fetch('/api/quran/verse/1:1?v=3').then((r) => r.json()).then((v) => setBismillah(v.arabic)).catch(() => {});
  }, []);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || status !== 'idle') return;
    const io = new IntersectionObserver((entries) => { if (entries[0].isIntersecting) { setStatus('loading'); loadPage(next); } }, { rootMargin: '800px' });
    io.observe(el);
    return () => io.disconnect();
  }, [status, next, loadPage]);

  const chapters = new Map(pages.flatMap((p) => p.chapters).map((ch) => [ch.id, ch]));
  const verses = fixPageTurns(pages.flatMap((p) => p.verses));
  const total = pages[0]?.totalVerses;

  // Quran ID: bookmarks on each ayah, and the reading place kept in the reader's account.
  const qid = useQuranId(verses);
  const signedIn = qid.me.enabled && qid.me.signedIn;
  const currentKey = useCurrentVerse(view, verses, progress.page);
  useSyncLastRead(signedIn, currentKey);
  const goTo = resume.goTo;
  const startPage = range.start, atStart = progress.page <= range.start;
  const remoteGo = useCallback((p: number) => { if (atStart) goTo(p); }, [atStart, goTo]);
  useRemoteResume(signedIn && pages.length > 0, startPage, range.end, remoteGo);

  if (!part) {
    return <div className="p-8"><h1 className="font-display text-2xl">That part of the Qur’an doesn’t exist.</h1><Link href="/" className="mt-4 inline-block underline">Go home</Link></div>;
  }

  return (
    <div style={{ ...tileStyle, ...theme.vars } as React.CSSProperties} className="min-h-dvh bg-paper text-ink">
      {/* How far through the juz you are, by mushaf page: a silver line that stays when the bars hide. */}
      <div aria-hidden className="fixed inset-x-0 top-0 z-40 h-[3px]">
        <div className="h-full rounded-r-full bg-[linear-gradient(90deg,#7d7b75,#e9e8e3_45%,#a9a7a1_70%,#f4f3ef)] transition-[width] duration-300 ease-out" style={{ width: `${progress.pct * 100}%` }} />
      </div>
      <header onFocus={chrome.show} className={cn('on-dark safe-t sticky top-0 z-30 bg-[#141414] text-white transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]', !chrome.shown && '-translate-y-full', chrome.instant && 'transition-none')}>
        <div className="mx-auto flex h-14 max-w-[720px] items-center gap-2 px-3">
          <Link href={circle ? `/circle/${circle}` : '/'} className="grid size-10 place-items-center rounded-full text-white/75 hover:bg-white/10 hover:text-white" aria-label={circle ? 'Back to your circle' : 'Home'}>
            <svg viewBox="0 0 16 16" aria-hidden className="size-4"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">{part.hizb ? `Hizb ${part.hizb}` : `Juz ${n}`} · <span className="font-normal text-white/65">{JUZ_NAMES[n - 1]}</span></p>
          </div>
          <button type="button" onClick={() => setSettingsOpen(true)} aria-label="Reading settings"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[13px] font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] hover:bg-white/15">
            <span className="font-display text-[15px] leading-none font-semibold">Aa</span>Settings
          </button>
        </div>
      </header>

      <div className="hero-band relative isolate -mt-14 overflow-hidden px-5 pt-20 pb-14 text-center text-white">
        <BandArt kind="lanterns" />
        <Medal label={part.hizb ?? n} caption={part.word} size={84} className="mx-auto" />
        <h1 className="mt-4 font-display text-[30px] leading-tight font-semibold tracking-[-0.03em]">{JUZ_NAMES[n - 1]}</h1>
        {(total || part.hizb) && (
          <p className="mt-1 text-sm text-white/60">{[part.hizb && partPlace('hizb', part.hizb), total && `${total} verses`].filter(Boolean).join(' · ')}</p>
        )}
      </div>

      {/* Tapping the text shows or hides the bars, as in a reading app. */}
      <main className={cn('mx-auto max-w-[720px]', prefs.view === 'page' ? 'px-1.5 pb-24 sm:px-5' : 'px-5 pb-36')} onClick={chrome.onTap}>
        {/* Switch between reading the page as in a printed mushaf and reading verse by verse. */}
        <div role="group" aria-label="Reading view" className="relative z-10 mx-auto -mt-6 mb-2 grid max-w-[320px] grid-cols-2 rounded-full bg-card p-1 shadow-[var(--shadow-pop)]">
          {([['verse', 'Verse by verse'], ['page', 'Page']] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={prefs.view === v} onClick={() => switchView(v)}
              className={cn('h-10 rounded-full text-[14px] font-medium transition-colors duration-150', prefs.view === v ? 'bg-ink text-card' : 'text-ink-2 hover:text-ink')}>
              {label}
            </button>
          ))}
        </div>

        {prefs.view === 'verse'
          ? verses.map((v, i) => {
            const ch = chapters.get(v.chapter);
            const startsChapter = v.number === 1 || i === 0;
            return (
              <Fragment key={v.key}>
                {startsChapter && ch && <SurahHeader ch={ch} from={v.number} bismillah={v.number === 1 && ch.bismillahPre ? bismillah : undefined} />}
                <article data-page={v.page} data-verse={v.key} className="border-b border-line py-6" aria-label={`Verse ${v.key}`}>
                  <p lang="ar" dir="rtl" className="quran text-right text-ink" style={{ fontSize: SIZES[prefs.size] }}
                    onClick={prefs.tajweedColours ? (e) => { const m = ruleAt(e.target); if (m) qid.notify(m); } : undefined}>
                    {prefs.tajweedColours && v.tajweed ? <TajweedText pieces={v.tajweed} theme={page} /> : v.arabic}<AyahMark n={v.number} />
                  </p>
                  <div className="mt-3 flex items-start gap-3">
                    <p className="min-w-0 flex-1 text-[16px] leading-relaxed text-ink-2"><span className="mr-2 text-[13px] font-semibold text-ink-3 tabular">{v.key}</span>{prefs.translation && v.translation}</p>
                    <BookmarkButton verseKey={v.key} on={qid.marks.has(v.key)} busy={qid.busy.has(v.key)} onToggle={() => qid.toggle(v.key)} />
                  </div>
                </article>
              </Fragment>
            );
          })
          : <MushafPages verses={verses} chapters={chapters} bismillah={bismillah} size={SIZES[prefs.size]}
            tajweed={prefs.tajweedColours ? page : null} onRule={(m) => qid.notify(m)} />}

        <div ref={sentinel} />
        {status === 'loading' && <div className="flex items-center justify-center gap-2 py-10 text-ink-3"><Spinner /> Loading verses</div>}
        {status === 'error' && (
          <div className="py-10 text-center">
            <p className="text-ink-2">The verses couldn’t load. Check your connection.</p>
            <Button variant="secondary" className="mt-4" onClick={() => { setStatus('loading'); loadPage(next); }}>Try again</Button>
          </div>
        )}
        {status === 'done' && (
          <div className="py-12 text-center">
            <p className="font-display text-2xl font-semibold">End of {part.hizb ? `hizb ${part.hizb}` : `juz ${n}`}</p>
            <p className="mt-2 text-ink-2">May Allah accept it from you.</p>
          </div>
        )}
        {resume.notice && (
          <div role="status" className="pointer-events-none fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-40 flex justify-center px-4">
            <div className="on-dark pointer-events-auto flex items-center gap-1 rounded-full bg-[#141414] py-1.5 pr-1.5 pl-4 text-[14px] text-white shadow-[0_12px_30px_-10px_rgb(0_0_0/0.5)]">
              <span>Picked up at page {resume.notice}</span>
              <button type="button" onClick={() => { resume.dismiss(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                className="ml-2 rounded-full bg-white/12 px-3 py-1.5 text-[13px] font-medium hover:bg-white/20">Start of {part.word}</button>
              <button type="button" onClick={resume.dismiss} aria-label="Dismiss" className="grid size-8 place-items-center rounded-full text-white/60 hover:text-white">
                <svg viewBox="0 0 16 16" aria-hidden className="size-3.5"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              </button>
            </div>
          </div>
        )}
        <p className="mt-6 text-center text-[12px] text-ink-3">Arabic text (Uthmani), tajweed markings and Sahih International translation from the Quran Foundation.</p>
      </main>

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen} title="Reading settings">
        <div className="flex flex-col gap-5 pb-6">
          <QuranIdSettings me={qid.me} count={verses.filter((v) => qid.marks.has(v.key)).length} word={part.word} onSignOut={qid.signOut} />
          <ThemePicker />
          <div>
            <p className="mb-2 text-[13px] font-medium text-ink-3">Page colour</p>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(THEMES) as Theme[]).map((t) => {
                const v = { ...THEMES.light.vars, ...THEMES[t].vars };
                const bg = v['--color-paper'] ?? 'var(--color-paper)', fg = v['--color-ink'] ?? 'var(--color-ink)';
                return (
                  <button key={t} type="button" aria-pressed={prefs.theme === t} onClick={() => setPrefs({ theme: t })}
                    className={cn('flex h-[72px] flex-col items-center justify-center gap-1 rounded-2xl transition-shadow', prefs.theme === t ? 'shadow-[0_0_0_2px_var(--color-ink)]' : 'shadow-[0_0_0_1px_var(--color-line-2)]')}
                    style={{ background: bg, color: fg }}>
                    <span lang="ar" className="quran text-[20px] leading-none">بِسۡمِ</span>
                    <span className="text-[12px] font-medium">{THEMES[t].label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <p className="mb-2 text-[13px] font-medium text-ink-3">View</p>
            <div className="grid grid-cols-2 gap-2">
              {([['verse', 'Verse by verse', 'One verse at a time, with translation'], ['page', 'Page', 'The Arabic as it sits in the mushaf']] as const).map(([v, label, hint]) => (
                <button key={v} type="button" aria-pressed={prefs.view === v} onClick={() => setPrefs({ view: v })}
                  className={cn('rounded-2xl p-3 text-left transition-shadow', prefs.view === v ? 'shadow-[0_0_0_2px_var(--color-ink)]' : 'shadow-[0_0_0_1px_var(--color-line-2)]')}>
                  <span className="block text-[15px] font-medium">{label}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-ink-3">{hint}</span>
                </button>
              ))}
            </div>
          </div>
          <label className={cn('flex items-center justify-between gap-3', prefs.view === 'page' && 'opacity-45')}>
            <span>
              <span className="block text-[15px] font-medium">English translation</span>
              <span className="block text-[13px] text-ink-3">{prefs.view === 'page' ? 'Shown in verse by verse view' : 'Sahih International'}</span>
            </span>
            <input type="checkbox" className="peer sr-only" checked={prefs.translation} disabled={prefs.view === 'page'} onChange={(e) => setPrefs({ translation: e.target.checked })} />
            <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-control-off transition-colors peer-checked:bg-ink after:absolute after:top-0.5 after:left-0.5 after:size-6 after:rounded-full after:bg-card after:shadow after:transition-transform peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink" />
          </label>
          <div className="flex flex-col gap-3">
            <label className="flex items-center justify-between gap-3">
              <span>
                <span className="block text-[15px] font-medium">Tajweed colours</span>
                <span className="block text-[13px] text-ink-3">Colours each tajweed rule, for learning</span>
              </span>
              <input type="checkbox" className="peer sr-only" checked={prefs.tajweedColours} onChange={(e) => setPrefs({ tajweedColours: e.target.checked })} />
              <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-control-off transition-colors peer-checked:bg-ink after:absolute after:top-0.5 after:left-0.5 after:size-6 after:rounded-full after:bg-card after:shadow after:transition-transform peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink" />
            </label>
            {prefs.tajweedColours && <TajweedKey dark={appTheme === 'dark'} />}
          </div>
          <div>
            <p className="mb-2 text-[13px] font-medium text-ink-3">Arabic size</p>
            <div className="flex items-center gap-3">
              <button type="button" aria-label="Smaller Arabic text" disabled={prefs.size === 0} onClick={() => setPrefs({ size: prefs.size - 1 })} className={buttonClass('secondary', 'md', 'size-11 px-0 disabled:opacity-35')}>A−</button>
              <p lang="ar" dir="rtl" className="quran flex-1 truncate text-center text-ink" style={{ fontSize: SIZES[prefs.size], lineHeight: 1.6 }}>بِسْمِ ٱللَّهِ</p>
              <button type="button" aria-label="Larger Arabic text" disabled={prefs.size === SIZES.length - 1} onClick={() => setPrefs({ size: prefs.size + 1 })} className={buttonClass('secondary', 'md', 'size-11 px-0 disabled:opacity-35')}>A+</button>
            </div>
          </div>
          <button type="button" onClick={() => setSettingsOpen(false)} className={buttonClass('primary', 'lg', 'w-full')}>Done</button>
        </div>
      </Sheet>

      <Toast text={qid.toast} />

      <div onFocus={chrome.show} className={cn('pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-paper from-55% via-paper/90 via-75% to-transparent px-4 pt-12 pb-[max(1rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]', !chrome.shown && 'translate-y-[calc(100%+8px)]', !circle && 'bg-none', chrome.instant && 'transition-none')}>
        {progress.page > 0 && (
          <p aria-live="off" className={cn('mx-auto w-fit text-center text-[12px] font-medium text-ink-3 tabular', circle ? 'mb-2.5' : 'pointer-events-auto rounded-full bg-card px-3 py-1.5 shadow-[var(--shadow-pop)]')}>
            Page {progress.page} · {progress.left === 0 ? `last page of the ${part.word}` : `${progress.left} ${progress.left === 1 ? 'page' : 'pages'} left`}
          </p>
        )}
        {circle && <Link href={`/circle/${circle}`} className={buttonClass('primary', 'lg', 'pointer-events-auto mx-auto flex w-full max-w-[440px] text-card hover:bg-ink/90')}>Finished? Mark it complete</Link>}
      </div>
    </div>
  );
}

/** End-of-verse ornament: a drawn rosette with the verse number centred inside it. */
function AyahMark({ n }: { n: number }) {
  const d = toArabicDigits(n);
  return (
    <span aria-hidden className="relative mx-[0.08em] inline-grid size-[1.2em] shrink-0 place-items-center align-middle text-ink-2">
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full" fill="none" stroke="currentColor">
        <path d="M20 2.5l4.6 6.4 7.8-1.3-1.3 7.8 6.4 4.6-6.4 4.6 1.3 7.8-7.8-1.3L20 37.5l-4.6-6.4-7.8 1.3 1.3-7.8L2.5 20l6.4-4.6-1.3-7.8 7.8 1.3z" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="20" cy="20" r="10.5" strokeWidth="1.1" opacity="0.6" />
      </svg>
      <span className="relative font-medium leading-none text-ink" style={{ fontSize: d.length > 2 ? '0.42em' : '0.52em' }}>{d}</span>
    </span>
  );
}

function SurahHeader({ ch, from, bismillah, framed = true }: { ch: Chapter; from: number; bismillah?: string; framed?: boolean }) {
  return (
    <div className={cn('mt-8 mb-2 text-center', framed && 'rounded-[22px] bg-card px-4 py-4 shadow-[var(--shadow-card)]')}>
      <div className="quran text-[26px]"><SurahBanner name={ch.nameArabic} /></div>
      <p className="mt-3 text-[15px] font-semibold">{ch.nameSimple}</p>
      <p className="text-[13px] text-ink-2">{ch.translatedName}{from !== 1 && ` · from verse ${from}`}</p>
      {bismillah && <p lang="ar" className="quran mt-3 text-[24px] text-ink">{bismillah}</p>}
    </div>
  );
}

/**
 * Page view, line for line as printed: every word carries its line in the 15-line Madani
 * mushaf, so each line is laid out on its own and justified edge to edge. Empty lines
 * just before a surah's first verse hold its name and the Bismillah, as on the page.
 */
/** `tajweed` is the page theme to colour tajweed rules for, or null for plain text. */
function MushafPages({ verses, chapters, bismillah, size, tajweed, onRule }: {
  verses: Verse[]; chapters: Map<number, Chapter>; bismillah?: string; size: number; tajweed: string | null; onRule: (meaning: string) => void;
}) {
  type Tok = { t: string; tj?: TajweedPiece[]; end: boolean; n: number; first: boolean; chapter: number; number: number };
  const pages = new Map<number, Map<number, Tok[]>>();
  for (const v of verses) {
    (v.words ?? []).forEach((w, i) => {
      const lines = pages.get(w.page) ?? new Map<number, Tok[]>();
      pages.set(w.page, lines);
      const line = lines.get(w.line) ?? [];
      lines.set(w.line, line);
      line.push({ t: w.t, tj: w.tj, end: w.end, n: v.number, first: i === 0, chapter: v.chapter, number: v.number });
    });
  }
  const order = [...pages.keys()].sort((a, b) => a - b);
  const lastPage = order[order.length - 1];

  // Where the next text line on or after (page, line) begins, to name what an empty line holds.
  const nextText = (pi: number, line: number) => {
    for (let k = pi; k < order.length; k++) {
      const lines = pages.get(order[k])!;
      for (let l = k === pi ? line : 1; l <= 15; l++) if (lines.get(l)?.length) return { k, l, tok: lines.get(l)![0] };
    }
    return null;
  };

  return (
    <div className="mt-4 flex flex-col">
      {order.map((p, pi) => {
        const lines = pages.get(p)!;
        const filled = [...lines.keys()];
        const firstLine = Math.min(...filled), lastLine = Math.max(...filled);
        const rows: React.ReactNode[] = [];
        for (let l = 1; l <= 15; l++) {
          const toks = lines.get(l);
          if (toks?.length) {
            const short = toks.length <= 3;
            rows.push(
              <div key={l} dir="rtl" className={cn('flex items-baseline whitespace-nowrap data-[wrap]:block data-[wrap]:whitespace-normal data-[wrap]:text-justify', short ? 'justify-center gap-[0.3em]' : 'justify-between gap-x-[0.12em]')}>
                {toks.map((t, i) => <Fragment key={i}>{i > 0 && ' '}{t.end ? <AyahMark n={t.n} /> : <span>{tajweed && t.tj ? <TajweedText pieces={t.tj} theme={tajweed} /> : t.t}</span>}</Fragment>)}
              </div>,
            );
            continue;
          }
          // An empty line: a surah heading or Bismillah if a surah starts right after, else blank.
          const nx = nextText(pi, l);
          const startsSurah = nx && nx.tok.first && nx.tok.number === 1;
          if (pi === 0 && l < firstLine && !startsSurah) continue;        // belongs to the juz before
          if (p === lastPage && l > lastLine) continue;                  // not loaded yet / next juz
          if (startsSurah && nx) {
            const ch = chapters.get(nx.tok.chapter);
            const gap = nx.k === pi ? nx.l - l : 15 - l + nx.l;           // empty lines left before the text
            const isBismillah = ch?.bismillahPre && gap === 1;
            if (ch && isBismillah) { rows.push(<p key={l} className="text-center">{bismillah}</p>); continue; }
            if (ch && gap <= (ch.bismillahPre ? 2 : 1)) {
              rows.push(
                <SurahBanner key={l} name={ch.nameArabic} />,
              );
              continue;
            }
          }
          rows.push(<div key={l} aria-hidden>&nbsp;</div>);
        }
        return (
          // Each page fills the screen, like a printed page: full pages spread their 15 lines top to bottom.
          <section key={p} data-page={p} aria-label={`Page ${p}`} className="flex min-h-[100svh] snap-start flex-col py-1.5">
            <div className="flex flex-1 flex-col rounded-[22px] bg-card p-1.5 shadow-[var(--shadow-card)] sm:p-2">
              {/* Line size follows the page width, so a printed line always fits; the size setting caps it. */}
              <div lang="ar" onClick={tajweed ? (e) => { const m = ruleAt(e.target); if (m) onRule(m); } : undefined} className="quran flex flex-1 flex-col rounded-[17px] px-2.5 pt-6 pb-4 text-ink shadow-[inset_0_0_0_1px_var(--color-line-2)] [container-type:inline-size] sm:px-6">
                <FitLines size={size} spread={rows.length >= 13}>{rows}</FitLines>
                <p className="mt-4 text-center font-sans text-[13px] text-ink-3 tabular" dir="ltr"><span className="quran text-[15px]">{toArabicDigits(p)}</span> · Page {p}</p>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

/**
 * Shrinks a page's text until its widest printed line fits the frame (fonts differ in
 * width from the one the mushaf was set in), but never below 18px: a line that still
 * doesn't fit at that size wraps onto a second line instead.
 */
const MIN_PAGE_SIZE = 18;

function FitLines({ size, spread, children }: { size: number; spread?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = `${size}px`;
      const rows = [...el.querySelectorAll<HTMLElement>(':scope > div[dir=rtl]')];
      rows.forEach((r) => delete r.dataset.wrap);
      const ratio = Math.min(1, ...rows.map((r) => r.clientWidth / Math.max(1, r.scrollWidth)));
      const fitted = Math.max(Math.min(size, MIN_PAGE_SIZE), Math.floor(size * ratio * 0.97 * 10) / 10);
      el.style.fontSize = `${fitted}px`;
      rows.forEach((r) => { if (r.scrollWidth > r.clientWidth + 1) r.dataset.wrap = ''; });
    };
    fit();
    document.fonts?.ready.then(fit);
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement ?? el);
    return () => ro.disconnect();
  }, [size, children]);
  return <div ref={ref} className={cn('flex flex-1 flex-col', spread ? 'justify-between' : 'justify-start')} style={{ fontSize: size, lineHeight: 2.05 }}>{children}</div>;
}

/**
 * Immersive reading: the header and bottom bar slide away as you scroll down through the
 * text, and come back when you scroll up, reach the top, or tap the page.
 */
function useImmersive() {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY, d = y - last;
      if (Date.now() < landingUntil) { last = y; return; }  // the app placing a page, not the reader
      if (y < 160) setShown(true);
      else if (d > 8) setShown(false);
      else if (d < -8) setShown(true);
      if (Math.abs(d) > 8) last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const onTap = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('a,button,input,label')) return;
    if (window.getSelection()?.toString()) return;  // selecting text, not tapping
    setShown((v) => !v);
  }, []);
  const hide = useCallback(() => setShown(false), []);
  // Keyboard focus is never hidden behind a bar that slid away: Tab brings the bars back at once
  // (no slide, so the browser doesn't scroll to reach them), and focus arriving any other way does too.
  const [instant, setInstant] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      flushSync(() => { setInstant(true); setShown(true); });
    };
    const onPointer = () => setInstant(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onPointer); };
  }, []);
  const show = useCallback(() => setShown(true), []);
  return { shown, onTap, hide, show, instant };
}

/** An eight-point star (the app's medal shape) centred at cx, cy. */
function star(cx: number, cy: number, r: number) {
  const pts: string[] = [];
  for (let k = 0; k < 16; k++) {
    const a = (Math.PI / 8) * k - Math.PI / 2, rr = k % 2 ? r * 0.72 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/**
 * The opening of a surah, after the illuminated headers of printed mushafs, in the app's
 * medal finish: a silver-framed band with pointed ends, silver-rimmed star medallions at
 * each side, and the name in white on a dark cartouche with a silver rim, like a medal's
 * label. Drawn at a fixed proportion so it scales as one piece with the page.
 */
function SurahBanner({ name }: { name: string }) {
  const silver = 'url(#sb-silver)', rim = 'url(#sb-rim)', dark = '#141414';
  const side = (x: number, dir: 1 | -1) => (
    <g>
      <polygon points={star(x, 26, 14)} fill={rim} stroke={rim} strokeWidth="1.2" strokeLinejoin="round" />
      <polygon points={star(x, 26, 11.2)} fill={dark} />
      <polygon points={star(x, 26, 6.4)} fill="none" stroke={silver} strokeWidth="0.8" />
      <circle cx={x} cy={26} r={2} fill={silver} />
      <line x1={x + dir * 18} y1={26} x2={x + dir * 58} y2={26} stroke="#a9a7a1" strokeWidth="1" />
      <polygon points={`${x + dir * 38},22 ${x + dir * 42},26 ${x + dir * 38},30 ${x + dir * 34},26`} fill={rim} />
      <circle cx={x + dir * 27} cy={26} r={1.4} fill={silver} />
      <circle cx={x + dir * 50} cy={26} r={1.4} fill={silver} />
    </g>
  );
  return (
    <div role="heading" aria-level={2} aria-label={`Surah ${name}`} className="relative mx-auto my-[0.5em] w-full max-w-[460px] [container-type:inline-size]">
      <svg viewBox="0 0 360 52" aria-hidden className="block w-full">
        <defs>
          {/* The medal's silver: bright, deep, bright, deep, for a turned-metal sheen. */}
          <linearGradient id="sb-rim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f4f3ef" /><stop offset="0.45" stopColor="#a9a7a1" /><stop offset="0.7" stopColor="#e9e8e3" /><stop offset="1" stopColor="#7d7b75" />
          </linearGradient>
          <linearGradient id="sb-silver" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#8d8b85" /><stop offset="0.25" stopColor="#d9d8d3" /><stop offset="0.5" stopColor="#9c9a94" /><stop offset="0.75" stopColor="#d9d8d3" /><stop offset="1" stopColor="#8d8b85" />
          </linearGradient>
          <linearGradient id="sb-sheen" x1="0" y1="0" x2="0" y2="1">
            {/* The band's fill follows the page colour, so it sits right on Light, Sepia and Night. */}
            <stop offset="0" style={{ stopColor: 'var(--color-card)' }} /><stop offset="1" style={{ stopColor: 'var(--color-paper-2)' }} />
          </linearGradient>
        </defs>
        <path d="M22 3H338L357 26L338 49H22L3 26Z" fill="url(#sb-sheen)" stroke={rim} strokeWidth="2" strokeLinejoin="round" />
        <path d="M25.5 7.5H334.5L349.5 26L334.5 44.5H25.5L10.5 26Z" fill="none" stroke={silver} strokeWidth="0.8" strokeLinejoin="round" />
        {side(36, 1)}
        {side(324, -1)}
        <rect x="104" y="9" width="152" height="34" rx="17" fill={rim} />
        <rect x="106.5" y="11.5" width="147" height="29" rx="14.5" fill={dark} />
        <rect x="109.5" y="14.5" width="141" height="23" rx="11.5" fill="none" stroke={silver} strokeWidth="0.6" strokeOpacity="0.7" />
      </svg>
      <span dir="rtl" className="quran absolute inset-x-0 top-1/2 -translate-y-1/2 text-center leading-none text-white" style={{ fontSize: 'min(6.2cqi, 27px)' }}>سُورَةُ {name}</span>
    </div>
  );
}

/**
 * Where you are in the juz, by mushaf page: the page under the top third of the screen,
 * how many pages of the juz are left, and how far through it that is.
 */
function useReadingProgress(start: number, end: number) {
  const [state, setState] = useState({ page: 0, left: 0, pct: 0 });
  useEffect(() => {
    const count = end - start + 1;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const mark = window.innerHeight * 0.35;
      let page = 0;
      for (const el of document.querySelectorAll<HTMLElement>('[data-page]')) {
        if (el.getBoundingClientRect().top > mark) break;
        page = Number(el.dataset.page) || page;
      }
      if (!page) return setState({ page: 0, left: 0, pct: 0 });
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4 && page >= end;
      const pct = atEnd ? 1 : Math.min(1, Math.max(0, (page - start + 0.5) / count));
      setState((s) => (s.page === page && s.pct === pct ? s : { page, left: Math.max(0, end - page), pct }));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(measure); };
    window.addEventListener('scroll', onScroll, { passive: true });
    const t = window.setInterval(measure, 1500); // pick up pages as they load in
    measure();
    return () => { window.removeEventListener('scroll', onScroll); window.clearInterval(t); cancelAnimationFrame(frame); };
  }, [start, end]);
  return state;
}

/**
 * The ayah you're reading: in verse view the last one whose top has passed a third of the way
 * down the screen; in page view the first ayah on the page you're on.
 */
function useCurrentVerse(view: Prefs['view'], verses: Verse[], page: number) {
  const [key, setKey] = useState<string | null>(null);
  const onPage = verses.find((v) => v.page === page)?.key ?? null;
  useEffect(() => {
    if (view === 'page') return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const mark = window.innerHeight * 0.35;
      let at: string | null = null;
      for (const el of document.querySelectorAll<HTMLElement>('[data-verse]')) {
        if (el.getBoundingClientRect().top > mark) break;
        at = el.dataset.verse ?? at;
      }
      setKey(at);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(measure); };
    window.addEventListener('scroll', onScroll, { passive: true });
    measure();
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  }, [view, verses.length]);
  return view === 'page' ? onPage : key;
}

/**
 * Remembers the page you were on in each juz (on this device) and brings you back to it.
 * Returns the page to scroll to on arrival, and a short notice once you're there.
 */
const POS_KEY = (key: string) => `ourkhatm:pos:${key}`;

function useResume(key: string, start: number, end: number, page: number) {
  // A saved page past the start of the juz is where we go back to.
  const [target, setTarget] = useState<number | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(POS_KEY(key)) ?? 'null') as { page: number } | null;
      return saved && saved.page > start && saved.page <= end ? saved.page : null;
    } catch { return null; }   // nothing saved, private mode, or rendering on the server
  });
  const [notice, setNotice] = useState<number | null>(null);

  // Save as you read, once we're past restoring.
  useEffect(() => {
    if (!page || target) return;
    try { localStorage.setItem(POS_KEY(key), JSON.stringify({ page, at: Date.now() })); } catch { /* private mode */ }
  }, [key, page, target]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const arrived = useCallback(() => { if (target) setNotice(target); setTarget(null); }, [target]);
  const dismiss = useCallback(() => setNotice(null), []);
  /** Go to a page found later, such as the place saved in the reader's Quran ID. */
  const goTo = useCallback((p: number) => { if (p > start && p <= end) setTarget(p); }, [start, end]);
  return { target, notice, arrived, dismiss, goTo };
}

/**
 * Scrolls a page to the top of the screen and keeps it there while the pages around it
 * finish sizing their text (the Qur'an font can arrive late, changing heights), until the
 * layout settles or you start scrolling yourself. These scrolls don't toggle the bars.
 */
let landingUntil = 0;

function landOn(page: number, offset: number) {
  if (!page) return;
  const go = () => {
    const el = document.querySelector<HTMLElement>(`[data-page="${page}"]`);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: 'instant' });
  };
  landingUntil = Date.now() + 4000;
  go();
  const ro = new ResizeObserver(() => { if (Date.now() < landingUntil) go(); });
  ro.observe(document.body);
  document.fonts?.ready.then(() => { if (Date.now() < landingUntil) go(); });
  const stop = () => { landingUntil = 0; ro.disconnect(); window.removeEventListener('wheel', stop); window.removeEventListener('touchstart', stop); window.removeEventListener('keydown', stop); };
  window.addEventListener('wheel', stop, { passive: true });
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('keydown', stop);
  setTimeout(stop, 4000);
}
