'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Avatar, Button, Field, Spinner, buttonClass, cn, inputClass } from '@/components/ui';
import { CheckIcon } from '@/components/juz-grid';
import { errorMessage, inviteForJoinCode, isJoinCode } from '@/lib/khatm/client';
import { plural, targetText } from '@/lib/format';
import { personHue } from '@/lib/juz';

type Member = { id: string; user_id: string | null; display_name: string; role: string; status: string; joined_at: string };
type Row = {
  id: string; circle_id: string; role: string;
  circles: {
    name: string; invite_code: string; status: string; created_by: string; target_label: string | null; target_date: string | null;
    circle_members: Member[];
    juz_assignments: { juz_number: number; status: string; participant_id: string | null }[];
  } | null;
};

/** A short note after you delete or leave a circle. */
function GoneNotice() {
  const search = useSearchParams();
  const router = useRouter();
  const [text] = useState(() => (search.get('deleted') ? 'Circle deleted.' : search.get('left') ? 'You left the circle.' : null));
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!text) return;
    router.replace('/circles', { scroll: false });
    // The live region is on the page first and the text arrives after, so screen readers announce it.
    const show = setTimeout(() => setShown(true), 100);
    const hide = setTimeout(() => setShown(false), 4000);
    return () => { clearTimeout(show); clearTimeout(hide); };
  }, [text, router]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex justify-center px-4">
      {text && shown && <p className="on-dark rounded-full bg-[#141414] px-4 py-2.5 text-[14px] text-white shadow-[0_12px_30px_-10px_rgb(0_0_0/0.5)]">{text}</p>}
    </div>
  );
}

export function CirclesList() {
  return <><GoneNotice /><CirclesListInner /></>;
}

function CirclesListInner() {
  const [rows, setRows] = useState<Row[] | null>();
  const [today] = useState(() => new Date(new Date().toDateString()).getTime());

  useEffect(() => {
    (async () => {
      const s = supabaseBrowser();
      const { data: session } = await s.auth.getSession();
      if (!session.session) return setRows([]);
      const { data, error } = await s
        .from('circle_members')
        .select('id, circle_id, role, circles(name, invite_code, status, created_by, target_label, target_date, circle_members(id, user_id, display_name, role, status, joined_at), juz_assignments(juz_number, status, participant_id))')
        .eq('user_id', session.session.user.id)
        .eq('status', 'active')
        .order('joined_at', { ascending: false });
      setRows(error ? null : ((data ?? []) as unknown as Row[]));
    })();
  }, []);

  if (rows === undefined) {
    return <div className="mt-8 grid animate-pulse gap-3" aria-busy="true" aria-label="Loading your circles">{[0, 1].map((i) => <div key={i} className="h-28 rounded-[24px] bg-paper-2" />)}</div>;
  }
  if (rows === null) return <p className="mt-6 text-ink-2">Your circles couldn’t load. Check your connection and refresh.</p>;
  if (rows.length === 0) {
    return (
      <div className="rounded-[26px] bg-card p-6 shadow-[var(--shadow-pop)]">
        <p className="font-display text-xl font-semibold">No circles on this device yet</p>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">Start one, enter a circle code or invite link below, or restore your circles with a recovery code.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/create" className={buttonClass('primary')}>Start a khatm</Link>
          <Link href="/recover" className={buttonClass('secondary')}>Use a recovery code</Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <ul className="grid gap-3">
        {rows.filter((r) => r.circles).map((r) => <CircleCard key={r.circle_id} row={r} today={today} />)}
      </ul>
      <p className="mt-5 px-1 text-center text-[14px] leading-relaxed text-ink-2">
        Using another phone? <Link href="/recover" className="font-medium text-ink underline underline-offset-4">Save a recovery code</Link>
      </p>
    </>
  );
}

/** One circle at a glance: progress, who's in it, the deadline, and where your own juz stands. */
function CircleCard({ row, today }: { row: Row; today: number }) {
  const c = row.circles!;
  const joined = c.circle_members.filter((m) => m.status === 'active').sort((a, b) => a.joined_at.localeCompare(b.joined_at));
  const invited = c.circle_members.filter((m) => m.status === 'invited').length;
  const organiser = joined.find((m) => m.role === 'organiser');
  const total = c.juz_assignments.length || 30;
  const word = total === 60 ? 'hizb' : 'juz';
  const done = c.juz_assignments.filter((j) => j.status === 'completed').length;
  const open = c.juz_assignments.filter((j) => j.status === 'available').length;
  const mine = c.juz_assignments.filter((j) => j.participant_id === row.id).sort((a, b) => a.juz_number - b.juz_number);
  const complete = c.status === 'completed';

  const target = targetText(c.target_label, c.target_date);
  const days = c.target_date ? Math.round((new Date(`${c.target_date}T00:00:00`).getTime() - today) / 86_400_000) : null;
  const due = complete || days === null ? null : days < 0 ? 'past the date' : days === 0 ? 'today' : days === 1 ? '1 day left' : `${days} days left`;

  const myDoneCount = mine.filter((j) => j.status === 'completed').length;
  const myAllDone = mine.length > 0 && myDoneCount === mine.length;
  const myLabel = mine.length === 1 ? `${word === 'hizb' ? 'Hizb' : 'Juz'} ${mine[0].juz_number}` : `Your ${mine.length} ${word}`;

  return (
    <li className="min-w-0">
      <Link href={`/circle/${c.invite_code}`} className="hover-lift block rounded-[24px] bg-card p-5 shadow-[var(--shadow-pop)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-xl leading-tight font-semibold break-words line-clamp-2">{c.name}</p>
            <p className="mt-1 text-[13px] leading-snug text-ink-3">
              {row.role === 'organiser'
                ? (organiser?.user_id === c.created_by ? 'You started this' : 'You look after this')
                : organiser ? `${organiser.user_id === c.created_by ? 'Started' : 'Looked after'} by ${organiser.display_name}` : 'Reader'}
              {target && ` · ${target.replace(/ · .*$/, '')}`}
              {due && <span className={cn(days !== null && days <= 3 && 'font-medium text-ink')}> · {due}</span>}
            </p>
          </div>
          {complete
            ? <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-[12px] font-semibold text-on-ink"><CheckIcon className="size-3" />Khatm</span>
            : <span className="shrink-0 text-[15px] font-semibold tabular">{done}<span className="font-normal text-ink-3">/30</span></span>}
        </div>

        <div aria-hidden className="mt-4 h-1.5 overflow-hidden rounded-full bg-paper-2">
          <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(done ? 3 : 0, (done / total) * 100)}%` }} />
        </div>
        {!complete && (
          <p className="mt-2 text-[13px] text-ink-3 tabular">
            {total - done} {word} to go{open > 0 && <> · <span className="font-medium text-ink-2">{open} unclaimed</span></>}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 border-t border-line pt-4">
          <div className="flex items-center gap-2">
            <div className="flex shrink-0 items-center">
              {joined.slice(0, 4).map((m) => <Avatar key={m.id} name={m.display_name} colors={personHue(m.id)} size={26} ring={false} className="-ml-2 shadow-[0_0_0_2px_var(--color-card)] first:ml-0" />)}
              {joined.length > 4 && <span className="-ml-2 grid h-[26px] min-w-[26px] place-items-center rounded-full bg-paper-2 px-1.5 text-[11px] font-semibold text-ink-2 shadow-[0_0_0_2px_var(--color-card)] tabular">+{joined.length - 4}</span>}
            </div>
            <span className="whitespace-nowrap text-[13px] text-ink-2">{plural(joined.length, 'reader')}{invited > 0 && <span className="text-ink-3"> · {invited} invited</span>}</span>
          </div>
          {/* Your own part, the thing you most need to know before opening it. */}
          {complete ? null
            : myAllDone ? <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-paper-2 px-2.5 py-1 text-[12px] font-semibold text-ink-2"><CheckIcon className="size-3" />{myLabel} done</span>
            : mine.length > 0 ? <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-2.5 py-1 text-[12px] font-semibold text-on-ink tabular"><span className="size-1.5 rounded-full bg-white" />{myLabel}{mine.length > 1 ? ` · ${myDoneCount} done` : ' · reading'}</span>
            : <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-medium text-ink-3 shadow-[inset_0_0_0_1px_var(--color-line-2)]">No {word} yet</span>}
        </div>
      </Link>
    </li>
  );
}

/** Accepts a circle code, a full invite link, or just the link's code. */
export function JoinByLink() {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isJoinCode(value)) {
      setBusy(true);
      try {
        const invite = await inviteForJoinCode(value);
        if (invite) return router.push(`/join/${invite}`);
        setError('No circle has that code. Check it with whoever shared it.');
      } catch (err) { setError(errorMessage(err)); }
      return setBusy(false);
    }
    const code = value.trim().match(/(?:\/join\/|\/circle\/)?([A-Za-z0-9_-]{8,})\/?$/)?.[1];
    if (!code) return setError('Enter the 8-character circle code, or paste the invite link.');
    router.push(`/join/${code}`);
  };
  return (
    <section id="join" aria-labelledby="join-title" className="mt-12 scroll-mt-6">
      <h2 id="join-title" className="font-display text-2xl font-semibold">Join a circle</h2>
      <form onSubmit={go} noValidate className="mt-4 flex flex-col gap-3">
        <Field id="invite" label="Circle code or invite link" hint="Type the code someone gave you, or paste their link." error={error}>
          <input id="invite" value={value} onChange={(e) => { setValue(e.target.value); setError(undefined); }} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="BCDF-2345"
            className={inputClass} aria-invalid={!!error} aria-describedby={error ? 'invite-error' : 'invite-hint'} />
        </Field>
        <Button type="submit" variant="secondary" disabled={busy}>{busy ? <><Spinner /> Finding it</> : 'Open circle'}</Button>
      </form>
    </section>
  );
}
