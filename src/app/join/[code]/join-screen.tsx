'use client';
import { use, useEffect, useState } from 'react';
import { track } from '@/lib/analytics';
import { BandNote, titleSize } from '@/components/note';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BandArt } from '@/components/band-art';
import { Avatar, Button, Chip, Field, Medal, Spinner, Wordmark, buttonClass, cn, inputClass } from '@/components/ui';
import { ensureSession, errorMessage, getOpenPlaces, getPreview, inviteForJoinCode, isJoinCode, rpc, type OpenPlace, type Preview } from '@/lib/khatm/client';
import { TILE, unitOf } from '@/lib/juz';
import { plural, shortName, targetText } from '@/lib/format';

export function JoinScreen({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null | undefined>();
  const [loadError, setLoadError] = useState<string>();
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [places, setPlaces] = useState<OpenPlace[]>([]);
  // A tapped place, or 'new' to join under your own name.
  const [pick, setPick] = useState<string | 'new' | null>(null);

  useEffect(() => {
    Promise.all([getPreview(code), getOpenPlaces(code).catch(() => [])])
      .then(async ([p, open]) => {
        // Someone put the short circle code in the address: send them to the real link.
        const invite = !p && isJoinCode(code) ? await inviteForJoinCode(code).catch(() => null) : null;
        if (invite) return router.replace(`/join/${invite}`);
        if (p?.is_member) router.replace(`/circle/${code}`);
        else { setPlaces([...open].sort((a, b) => (a.juz[0] ?? 99) - (b.juz[0] ?? 99))); setPreview(p); }
      })
      .catch((e) => setLoadError(errorMessage(e)));
  }, [code, router]);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    const place = places.find((x) => x.member_id === pick);
    const n = place ? place.display_name : name.trim();
    if (!n) return setError(places.length && pick !== 'new' ? 'Tap your name, or choose “I’m not on the list”.' : 'Add your name so the circle knows who’s reading.');
    if (n.length > 40) return setError('Keep it under 40 characters.');
    setBusy(true);
    setError(undefined);
    try {
      await ensureSession();
      await rpc('join_circle', { p_invite_code: code, p_display_name: n, p_place: place?.member_id ?? null });
      track('circle_joined', { took_reserved_place: !!place });
      router.push(`/circle/${code}?joined=1`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  if (loadError) return <Shell><Message title="We couldn’t load this circle" body={loadError} /></Shell>;
  if (preview === undefined) return <Shell><JoinSkeleton /></Shell>;
  if (preview === null) {
    return (
      <Shell>
        <Message title="This link doesn’t open a circle" body="Links have to match exactly, capitals included, so one that’s typed by hand can miss by a letter. Ask for the link to be sent as a message, or use the circle code instead." />
        <Link href="/circles#join" className={buttonClass('primary', 'md', 'mt-6 self-start')}>Enter a circle code</Link>
        <Link href="/create" className={buttonClass('secondary', 'md', 'mt-2 self-start')}>Start your own circle</Link>
      </Shell>
    );
  }

  const target = targetText(preview.target_label, preview.target_date);
  const unit = unitOf(preview.split_by);

  return (
    <main className="flex min-h-dvh flex-col pb-12">
      {/* Dark band with the invitation; the join card and its medal sit over its edge. */}
      <div className="hero-band relative isolate overflow-hidden px-5 text-center text-white">
        <BandArt kind="arches" />
        <header className="safe-t mx-auto flex h-16 max-w-[1040px] items-center sm:px-3"><Wordmark className="text-white" /></header>
        <div className="mx-auto max-w-[480px] pt-6 pb-32">
          <Chip lead={preview.organiser_name ? <Avatar name={preview.organiser_name} colors={{ solid: '#ffffff', on: '#141414' }} size={22} ring={false} /> : undefined}>
            {preview.organiser_name ? `${preview.organiser_name} invited you` : 'You’re invited'}
          </Chip>
          <h1 dir="auto" className={cn('mx-auto mt-4 max-w-[20ch] font-display leading-[1.05] font-semibold tracking-[-0.03em] text-balance break-words', titleSize(preview.name))}>{preview.name}</h1>
          {preview.description && <BandNote text={preview.description} />}
          <p className="mt-3 text-[14px] text-white/65">{plural(preview.participants, 'person', 'people')}{target && <> · {target}</>}</p>
        </div>
      </div>

      <section className="relative mx-auto -mt-20 w-[calc(100%-2.5rem)] max-w-[440px] rounded-[26px] bg-card px-5 pt-14 pb-5 shadow-[var(--shadow-pop)]">
        <Medal label={String(preview.completed)} caption={`of ${unit.total}`} size={80} className="absolute -top-10 left-1/2 -translate-x-1/2" />
        <div className="text-center">
          <p className="font-display text-[22px] leading-tight font-semibold tracking-[-0.03em]">{preview.completed === unit.total ? 'Khatm complete' : `${unit.total - preview.completed} ${unit.word} to go`}</p>
          <div className="mx-auto mt-4 h-1.5 overflow-hidden rounded-full bg-paper-2" aria-hidden>
            <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(preview.completed ? 3 : 0, (preview.completed / unit.total) * 100)}%` }} />
          </div>
          <p className="mt-2 text-[13px] text-ink-3 tabular">{preview.completed} done · {preview.available > 0 ? <span className="font-medium text-ink-2">{preview.available} still open</span> : `every ${unit.word} has a reader`}</p>
        </div>

        {preview.status === 'completed' ? (
          <p className="mt-6 text-[15px] leading-relaxed text-ink-2">All {unit.total} {unit.word} have been read, alhamdulillah. <Link href="/create" className="font-medium text-ink underline underline-offset-4">Start a new circle</Link></p>
        ) : (
          <form onSubmit={join} noValidate className="mt-6 flex flex-col gap-3 text-left">
            {places.length > 0 && pick !== 'new' && (
              <fieldset className="min-w-0">
                <legend className="mb-2 px-1 text-[13px] font-medium text-ink-3">Are you one of these?</legend>
                <div className="flex flex-col gap-1.5">
                  {places.map((p) => {
                    const on = pick === p.member_id;
                    return (
                      <button key={p.member_id} type="button" aria-pressed={on} onClick={() => { setPick(p.member_id); setError(undefined); }}
                        className={cn('flex items-center gap-3 rounded-[18px] px-3 py-2.5 text-left transition-[background-color,box-shadow] duration-150',
                          on ? 'bg-card shadow-[0_0_0_2px_var(--color-ink)]' : 'bg-paper-2/70 hover:bg-sand/70')}>
                        <Avatar name={p.display_name} colors={{ solid: on ? TILE.solid : TILE.tint, on: on ? TILE.on : TILE.deep }} size={34} ring={false} />
                        <span className="min-w-0 flex-1 font-medium break-words line-clamp-3"><bdi>{p.display_name}</bdi></span>
                        <span className="shrink-0 text-[13px] text-ink-3 tabular">{juzRange(p.juz, unit)}</span>
                      </button>
                    );
                  })}
                </div>
                <button type="button" onClick={() => setPick('new')} className="mt-3 w-full text-center text-[14px] font-medium text-ink-2 underline underline-offset-4 hover:text-ink">I’m not on the list</button>
              </fieldset>
            )}
            {(places.length === 0 || pick === 'new') && (
            <Field id="display-name" label="Your name" hint="That’s all we need. No account, no password." error={error}>
              <input id="display-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" autoFocus
                className={inputClass} aria-invalid={!!error} aria-describedby={error ? 'display-name-error' : 'display-name-hint'} />
            </Field>
            )}
            {places.length > 0 && pick !== 'new' && error && <p role="alert" className="px-1 text-sm text-danger">{error}</p>}
            {pick === 'new' && places.length > 0 && (
              <button type="button" onClick={() => setPick(null)} className="text-left text-[13px] text-ink-3 underline underline-offset-4 hover:text-ink">Back to the list</button>
            )}
            <Button type="submit" size="lg" disabled={busy} className="mt-1">
              {busy ? <><Spinner /> Joining</> : (() => { const p = places.find((x) => x.member_id === pick); return p ? `Join as ${shortName(p.display_name)}` : 'Join the circle'; })()}
            </Button>
          </form>
        )}
      </section>
      {preview.status !== 'completed' && places.length === 0 && (
        <p className="mt-4 text-center text-[13px] text-ink-3">{preview.available > 0 ? `${plural(preview.available, unit.word, unit.word)} still open to claim` : `Every ${unit.word} is claimed. You can still join and follow along.`}</p>
      )}
      {preview.status !== 'completed' && (
        <p className="mx-auto mt-5 max-w-[440px] px-5 text-center text-[14px] leading-relaxed text-ink-2">
          Already in this circle on another phone? <Link href="/recover#restore" className="font-medium text-ink underline underline-offset-4">Carry on here</Link>
        </p>
      )}
    </main>
  );
}

function juzRange(juz: number[], unit: ReturnType<typeof unitOf>) {
  if (!juz.length) return `No ${unit.word} yet`;
  const runs: string[] = [];
  let start = juz[0], prev = juz[0];
  for (const n of [...juz.slice(1), Infinity]) {
    if (n === prev + 1) { prev = n; continue; }
    runs.push(start === prev ? `${start}` : `${start}–${prev}`);
    start = prev = n;
  }
  return `${unit.Word} ${runs.join(', ')}`;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col px-5 pb-12">
      <div className="hero-band bleed relative isolate h-40 overflow-hidden px-5"><BandArt kind="arches" /><header className="safe-t mx-auto flex h-16 max-w-[1040px] items-center sm:px-3"><Wordmark className="text-white" /></header></div>
      <div className="relative -mt-16 flex flex-col">{children}</div>
    </main>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-[26px] bg-card p-6 shadow-[var(--shadow-pop)]">
      <h1 className="font-display text-[28px] leading-tight font-semibold tracking-[-0.015em]">{title}</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-ink-2">{body}</p>
    </div>
  );
}

export function JoinSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading circle" className="animate-pulse">
      <div className="h-64 rounded-[26px] bg-card shadow-[var(--shadow-pop)]" />
      <div className="mt-8 h-4 w-24 rounded bg-paper-2" />
      <div className="mt-3 h-13 rounded-2xl bg-paper-2" />
    </div>
  );
}
