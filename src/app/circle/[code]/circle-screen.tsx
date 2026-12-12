'use client';
import { use, useEffect, useRef, useState } from 'react';
import { track } from '@/lib/analytics';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { TextMorph } from 'torph/react';
import { Celebration } from '@/components/celebration';
import { BandNote, titleSize } from '@/components/note';
import { CircleMenu } from '@/components/circle-menu';
import { InviteSheet, useCopyCode } from '@/components/invite-sheet';
import { InstallApp } from '@/components/install-app';
import { JoinWelcome } from '@/components/join-welcome';
import { BookIcon, CheckIcon, GridLegend, JuzGrid } from '@/components/juz-grid';
import { Sheet } from '@/components/sheet';
import { BandArt, Lantern } from '@/components/band-art';
import { Avatar, BandHeader, Button, Chip, GOLD, GoldBadge, Medal, ShareOutIcon, Spinner, StarNumber, Wordmark, boxInputClass, buttonClass, cn } from '@/components/ui';
import { JUZ, MINE, partLabel, partName, partPlace, personHue, readHref, TILE, unitOf, type SplitBy } from '@/lib/juz';
import { deadlineText, plural, shortName, targetText, timeAgo } from '@/lib/format';
import { errorMessage, rpc, showJoinCode, useCircle, type Activity, type Assignment, type CircleState, type Member } from '@/lib/khatm/client';

type Ready = Extract<CircleState, { phase: 'ready' }>;
type Toast = { id: number; text: string; action?: { label: string; run: () => void }; tone?: 'error' };

const buzz = (ms: number | number[]) => { try { navigator.vibrate?.(ms); } catch { /* unsupported */ } };

export function CircleScreen({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const { state, refresh, patchJuz } = useCircle(code);

  useEffect(() => {
    if (state.phase === 'not_member') router.replace(`/join/${code}`);
  }, [state.phase, code, router]);

  if (state.phase === 'loading' || state.phase === 'not_member') return <CircleSkeleton />;
  if (state.phase === 'not_found') return <Problem title="This circle doesn’t exist" body="The link may be mistyped, or the organiser deleted the circle." />;
  if (state.phase === 'error') return <Problem title="We couldn’t load this circle" body={state.message} retry />;
  return <Dashboard code={code} data={state} refresh={refresh} patchJuz={patchJuz} />;
}

function Dashboard({
  code, data, refresh, patchJuz,
}: { code: string; data: Ready; refresh: ReturnType<typeof useCircle>['refresh']; patchJuz: ReturnType<typeof useCircle>['patchJuz'] }) {
  const { circle, members, juz, activity, reminders, userId } = data;
  const router = useRouter();
  const search = useSearchParams();
  const me = members.find((m) => m.user_id === userId);
  const isOrganiser = me?.role === 'organiser';
  const byId = new Map(members.map((m) => [m.id, m]));

  // 30 juz, or 60 hizb (two per juz). Every count and label below follows the circle's split.
  const split: SplitBy = circle.split_by === 'hizb' ? 'hizb' : 'juz';
  const unit = unitOf(split);
  const total = unit.total;
  const label = (n: number) => partLabel(split, n);
  const completed = juz.filter((j) => j.status === 'completed').length;
  const invited = members.filter((m) => m.status === 'invited');
  const invitedIds = new Set(invited.map((m) => m.id));
  // Juz set aside for someone who hasn't joined aren't being read yet.
  const waiting = juz.filter((j) => j.status === 'in_progress' && invitedIds.has(j.participant_id ?? '')).length;
  const reading = juz.filter((j) => j.status === 'in_progress').length - waiting;
  const open = total - completed - reading - waiting;
  const mine = juz.filter((j) => me && j.participant_id === me.id);
  const joined = members.filter((m) => m.status === 'active');
  const invitedWithJuz = invited.filter((m) => juz.some((j) => j.participant_id === m.id && j.status === 'in_progress'));

  // After the join deadline, hand the juz of anyone who hasn't joined to the readers who have.
  const sweptFor = useRef<string | null>(null);
  useEffect(() => {
    const deadline = circle.join_deadline;
    if (circle.status !== 'active' || !deadline || !invitedWithJuz.length || sweptFor.current === deadline) return;
    if (new Date(deadline).getTime() > Date.now()) return;
    sweptFor.current = deadline;
    rpc<number>('share_out_unjoined', { p_circle: circle.id })
      .then((moved) => { if (moved) refresh(['juz_assignments', 'circle_activities']); })
      .catch(() => { sweptFor.current = null; });
  }, [circle.id, circle.status, circle.join_deadline, invitedWithJuz.length, refresh]);

  // The sheet keeps its juz while it animates closed, so `open` and `n` are separate.
  const [sheet, setSheet] = useState<{ n: number; open: boolean } | null>(null);
  const setSelected = (n: number | null) => setSheet((prev) => (n ? { n, open: true } : prev && { ...prev, open: false }));
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [fresh] = useState(search.get('welcome') === 'new');
  const [inviteOpen, setInviteOpen] = useState(fresh);
  const [welcome, setWelcome] = useState(search.get('joined') === '1');
  const [shimmer, setShimmer] = useState(0);
  const [celebrate, setCelebrate] = useState(false);
  const [nudge, setNudge] = useState<{ member: Member; juz: number; open: boolean } | null>(null);
  const closeNudge = () => setNudge((prev) => prev && { ...prev, open: false });

  // Clean the one-time flags out of the URL so a refresh doesn't replay them.
  useEffect(() => {
    if (search.get('welcome') || search.get('joined')) router.replace(`/circle/${code}`, { scroll: false });
  }, [search, router, code]);

  // Someone else finished the last juz while we were watching: celebrate here too.
  const prevStatus = useRef(circle.status);
  useEffect(() => {
    if (prevStatus.current === 'active' && circle.status === 'completed') setCelebrate(true);
    prevStatus.current = circle.status;
  }, [circle.status]);

  const toastId = useRef(0);
  const toastHeld = useRef(false);
  const dismissToast = (id: number) => setToasts((all) => all.filter((x) => x.id !== id));
  const toast = (t: Omit<Toast, 'id'>) => {
    const id = ++toastId.current;
    setToasts((all) => [...all.slice(-1), { ...t, id }]);
    // Errors stay until dismissed. Others wait while the pointer or keyboard focus is on them.
    if (t.tone === 'error') return;
    const expire = () => { if (toastHeld.current) setTimeout(expire, 1500); else dismissToast(id); };
    setTimeout(expire, t.action ? 8000 : 4000);
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (err) {
      toast({ text: errorMessage(err), tone: 'error' });
      refresh(['juz_assignments', 'circles']);
    } finally { setBusy(false); }
  };

  const claim = (n: number) => run(async () => {
    if (!me) return;
    patchJuz(n, { status: 'in_progress', participant_id: me.id, claimed_at: new Date().toISOString() });
    setSelected(null);
    buzz(12);
    await rpc('claim_juz', { p_circle: circle.id, p_juz: n });
    track('part_claimed', { split_by: split, part: n });
    toast({ text: `${label(n)} is yours. Bismillah.`, action: { label: 'Read now', run: () => router.push(readHref(split, n, code)) } });
  });

  const uncomplete = (n: number) => run(async () => {
    patchJuz(n, { status: 'in_progress', completed_at: null });
    await rpc('uncomplete_juz', { p_circle: circle.id, p_juz: n });
    track('part_uncompleted', { split_by: split, part: n });
    toast({ text: `${label(n)} is back to reading.` });
  });

  const complete = (n: number) => run(async () => {
    patchJuz(n, { status: 'completed', completed_at: new Date().toISOString() });
    setSelected(null);
    buzz([10, 40, 18]);
    const finished = await rpc<boolean>('complete_juz', { p_circle: circle.id, p_juz: n });
    track('part_completed', { split_by: split, part: n, finished_khatm: !!finished });
    if (finished) track('khatm_completed', { split_by: split });
    if (finished) { prevStatus.current = 'completed'; setCelebrate(true); return; }
    const reached = milestones(split).find((m) => m.at < total && m.at === completed + 1);
    toast({ text: reached ? `${reached.cheer} ${label(n)} completed.` : `${label(n)} completed. Alhamdulillah.`, action: { label: 'Undo', run: () => uncomplete(n) } });
  });

  const release = (n: number) => run(async () => {
    patchJuz(n, { status: 'available', participant_id: null, claimed_at: null });
    setSelected(null);
    await rpc('release_juz', { p_circle: circle.id, p_juz: n });
    track('part_released', { split_by: split, part: n });
    toast({ text: `${label(n)} is open again.` });
  });

  const assign = (n: number, member: Member) => run(async () => {
    patchJuz(n, { status: 'in_progress', participant_id: member.id, claimed_at: new Date().toISOString() });
    setSelected(null);
    buzz(12);
    await rpc('assign_juz', { p_circle: circle.id, p_juz: n, p_member: member.id });
    track('part_assigned', { split_by: split, part: n });
    toast({ text: member.id === me?.id ? `${label(n)} is yours.` : `${label(n)} is now ${shortName(member.display_name)}’s.` });
  });

  const myReminders = reminders.filter((r) => me && r.recipient_id === me.id && !r.read_at);
  const selectedJuz = sheet ? juz.find((j) => j.juz_number === sheet.n) : undefined;
  const target = targetText(circle.target_label, circle.target_date);
  const pct = Math.round((completed / total) * 100);

  if (celebrate) {
    return <Celebration circleName={circle.name} members={members} completedAt={circle.completed_at} code={code} onClose={() => setCelebrate(false)} />;
  }

  return (
    <main className="mx-auto min-h-dvh max-w-[640px] px-4 pb-28 sm:px-6 lg:max-w-[1120px] lg:px-8">
      <header className="on-dark safe-t bleed sticky top-0 z-30 bg-[#141414] text-white">
        <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between px-5 sm:px-8">
        <Wordmark href="/circles" className="text-white" />
        <div className="flex items-center gap-1.5">
          <Button size="sm" className="bg-white text-ink hover:bg-white/90" onClick={() => setInviteOpen(true)}>
            <svg viewBox="0 0 16 16" aria-hidden className="size-4"><path d="M8 2v8M4.5 5.5 8 2l3.5 3.5M3 9.5V13h10V9.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Invite
          </Button>
          <CircleMenu circle={circle} isOrganiser={isOrganiser} organiserName={members.find((m) => m.role === 'organiser' && m.status === 'active')?.display_name} readers={joined.length} completed={completed} others={joined.filter((m) => m.id !== me?.id)}
            myOpenJuz={mine.filter((j) => j.status === 'in_progress').map((j) => j.juz_number)}
            onSaved={() => { refresh(['circles']); toast({ text: 'Circle updated.' }); }}
            onGone={(what) => router.replace(`/circles?${what}=1`)} />
        </div>
        </div>
      </header>

      {/* Dark band (Peloton-style); the progress card and its medal sit over its lower edge. */}
      <section className="hero-band bleed relative isolate -mt-16 overflow-hidden px-6 pt-24 pb-32 text-center text-white">
        <BandArt kind="umbrellas" />
        {(() => {
          const org = members.find((m) => m.role === 'organiser');
          return (
            <Chip lead={org ? <Avatar name={org.display_name} colors={personHue(org.id)} size={22} ring={false} /> : undefined}>
              {/* After a hand-over, the organiser may not be the person who started it. */}
              {isOrganiser
                ? (circle.created_by === userId ? 'You started this circle' : 'You look after this circle')
                : org?.user_id === circle.created_by ? `Started by ${org?.display_name ?? 'the organiser'}` : `Looked after by ${org?.display_name ?? 'the organiser'}`}
            </Chip>
          );
        })()}
        <h1 dir="auto" className={cn('mx-auto mt-4 max-w-[20ch] font-display leading-[1.05] font-semibold tracking-[-0.03em] text-balance break-words', titleSize(circle.name))}>{circle.name}</h1>
        {circle.description && <BandNote text={circle.description} />}
        <div className="mt-4 flex items-center justify-center gap-2.5">
          <div className="flex items-center">
            {/* Only people who have joined, solid, ringed in the band colour; the rest are a count. */}
            {joined.slice(0, 4).map((m) => <Avatar key={m.id} name={m.display_name} colors={personHue(m.id)} size={26} ring={false} className="-ml-2 shadow-[0_0_0_2px_#171717] first:ml-0" />)}
            {joined.length > 4 && <span className="-ml-2 grid h-[26px] min-w-[26px] place-items-center rounded-full bg-[#2a2a2a] px-1.5 text-[11px] font-semibold text-white/80 shadow-[0_0_0_2px_#171717] tabular">+{joined.length - 4}</span>}
          </div>
          <span className="text-[14px] text-white/70">{plural(joined.length, 'reader')}{invited.length > 0 && <> · {invited.length} invited</>}</span>
        </div>
        {circle.join_code && circle.status === 'active' && <BandCode code={circle.join_code} />}
      </section>

      {/* Wide screens: what you do on the left (progress, your juz, the grid), the people on the right. */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:items-start lg:gap-x-12">
      <div className="min-w-0">
      <Progress split={split} completed={completed} reading={reading} open={open} waiting={waiting} pct={pct} target={target} />

      {circle.status === 'completed' && (
        <Link href={`/circle/${code}/complete`} className="mt-5 flex items-center justify-between rounded-[22px] bg-clay p-4 pl-5 text-clay-on shadow-[var(--shadow-card)]">
          <span><span className="block font-display text-lg font-semibold">Khatm complete, alhamdulillah</span><span className="text-sm text-clay-on/80">Open the celebration and the closing dua</span></span>
          <span aria-hidden className="grid size-10 place-items-center rounded-full bg-paper text-ink">→</span>
        </Link>
      )}

      {isOrganiser && circle.status === 'active' && invited.length > 0 && (
        <div role="status" className="mt-5 flex items-start gap-3 rounded-[22px] bg-card p-4 shadow-[0_0_0_1px_var(--color-line-2)]">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium">{invited.length === 1 ? `${invited[0].display_name} hasn’t joined yet` : `${invited.length} people haven’t joined yet`}</p>
            <p className="mt-0.5 text-[13px] leading-snug text-ink-3">
              {circle.join_deadline && !invitedWithJuz.length
                ? `Their ${unit.word} were shared out to everyone who joined. They can still join with the link and help with open ${unit.word}.`
                : circle.join_deadline
                ? `If they haven’t joined by ${deadlineText(circle.join_deadline)}, their ${unit.word} will be shared out to everyone who has.`
                : 'Send the link again so they can tap their name.'}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setInviteOpen(true)}>Send link</Button>
        </div>
      )}

      {myReminders.map((r) => (
        <div key={r.id} role="status" className="mt-5 rounded-[22px] bg-olive-tint p-4 shadow-[0_0_0_1px_var(--color-line-2)]">
          <p className="text-[13px] font-medium text-olive">A gentle reminder from {byId.get(r.sender_id ?? '')?.display_name ?? 'your organiser'}</p>
          <p className="mt-1 text-[15px] leading-relaxed text-ink">{r.message}</p>
          <button type="button" className="mt-2 text-sm font-medium text-ink underline underline-offset-4" onClick={() => run(() => rpc('mark_reminders_read', { p_circle: circle.id }))}>Thanks, got it</button>
        </div>
      ))}


      {me && circle.status === 'active' && (
        <section aria-labelledby="your-juz" className="mt-8">
          <h2 id="your-juz" className="font-display text-[21px] font-semibold tracking-[-0.01em] text-ink">Your {unit.word}</h2>
          {mine.length === 0 ? (
            <div className="mt-3 flex items-center gap-4 rounded-[22px] border border-dashed border-line-2 p-4">
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-card shadow-[0_0_0_1px_var(--color-line)]"><BookIcon className="size-5 text-ink-3" /></span>
              <p className="text-[15px] leading-snug text-ink-2">{open > 0 ? (split === 'hizb' ? 'You haven’t picked a hizb yet. Tap any open half below to claim it.' : 'You haven’t picked a juz yet. Tap any open tile below to claim it.') : waiting > 0 ? `Your group’s ${unit.word} are set aside for them. Follow along as they join and read.` : `Every ${unit.word} is claimed. Follow along and make dua for your circle.`}</p>
            </div>
          ) : (
            <ul className="mt-3 flex flex-col gap-2.5">
              {/* The next juz to read is the big card; the whole share sits underneath as one compact card of tiles. */}
              {(() => {
                const ordered = [...mine.filter((j) => j.status !== 'completed'), ...mine.filter((j) => j.status === 'completed')];
                const row = (j: Assignment, compact: boolean) => (
                  <MyJuzRow key={j.juz_number} j={j} split={split} code={code} busy={busy} compact={compact} onComplete={() => setSelected(j.juz_number)} onUndo={() => uncomplete(j.juz_number)} />
                );
                return (
                  <>
                    {row(ordered[0], false)}
                    {ordered.length > 1 && <li><YourShare mine={mine} split={split} current={ordered[0].juz_number} onOpen={setSelected} /></li>}
                  </>
                );
              })()}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="grid-title" className="mt-8">
        <h2 id="grid-title" className="font-display text-[21px] font-semibold tracking-[-0.01em] text-ink">{split === 'hizb' ? <>The 60 hizb <span className="font-normal text-ink-3">· 2 in each juz</span></> : 'The 30 juz'}</h2>
        <div className="mt-2"><GridLegend split={split} /></div>
        <div className="mt-4">
          <JuzGrid key={shimmer} juz={juz} members={members} myMemberId={me?.id} onSelect={setSelected} shimmer={shimmer > 0} split={split} />
        </div>
      </section>

      </div>
      <div className="min-w-0 lg:sticky lg:top-24 lg:pt-6 lg:[&>section:first-child]:mt-0">
      <Readers split={split} members={members} juz={juz} me={me} isOrganiser={isOrganiser} active={circle.status === 'active'} onNudge={(member, n) => setNudge({ member, juz: n, open: true })} onInvite={() => setInviteOpen(true)} />
      <Feed split={split} activity={activity} byId={byId} meId={me?.id} circleName={circle.name} />
      <InstallApp className="mt-8" />
      </div>
      </div>

      <JuzSheet
        key={sheet?.n}
        a={selectedJuz}
        split={split}
        members={members}
        juz={juz}
        onAssign={assign}
        open={!!sheet?.open}
        owner={selectedJuz?.participant_id ? byId.get(selectedJuz.participant_id) : undefined}
        me={me}
        isOrganiser={isOrganiser}
        circleActive={circle.status === 'active'}
        busy={busy}
        code={code}
        onClose={() => setSelected(null)}
        onClaim={claim}
        onComplete={complete}
        onUncomplete={(n) => { setSelected(null); uncomplete(n); }}
        onRelease={release}
      />

      <InviteSheet word={unit.word} open={inviteOpen} onOpenChange={setInviteOpen} code={code} joinCode={circle.join_code} circleName={circle.name} fresh={fresh || (isOrganiser && members.length === 1)} invited={invited.map((m) => m.display_name)} />

      <NudgeSheet split={split} target={nudge} onClose={closeNudge} onSend={(member, message) => run(async () => {
        await rpc('send_nudge', { p_circle: circle.id, p_recipient: member.id, p_message: message });
        track('nudge_sent', {});
        closeNudge();
        toast({ text: `Reminder sent to ${member.display_name}.` });
      })} busy={busy} />

      <AnimatePresence>
        {welcome && me && (
          <JoinWelcome split={split} me={me} members={members} circleName={circle.name} open={open} mine={mine.filter((j) => j.status === 'in_progress').map((j) => j.juz_number)} targetLabel={circle.target_label} targetDate={circle.target_date}
            onDone={() => { setWelcome(false); setShimmer((s) => s + 1); }} />
        )}
      </AnimatePresence>

      <Toasts toasts={toasts} dismiss={dismissToast} hold={(on) => { toastHeld.current = on; }} />
    </main>
  );
}

function Progress({ split, completed, reading, open, waiting, pct, target }: { split: SplitBy; completed: number; reading: number; open: number; waiting: number; pct: number; target: string | null }) {
  const { total, word } = unitOf(split);
  const left = total - completed;
  return (
    <section aria-label="Progress" className="relative -mt-16 rounded-[26px] bg-card px-5 pt-14 pb-5 text-center shadow-[var(--shadow-pop)]">
      <Medal label={String(total)} caption={word} size={84} gold={left === 0} className="absolute -top-11 left-1/2 -translate-x-1/2" />
      <p aria-live="polite" className="font-display text-[24px] leading-tight font-semibold tracking-[-0.03em]">
        {left === 0 ? 'Khatm complete' : <><TextMorph>{String(left)}</TextMorph> {word} to go</>}
      </p>
      <p className="mt-1 text-[14px] text-ink-3">{target ?? 'No finish date set'}</p>
      <div className="mt-6 flex items-center gap-3 text-left">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between text-[13px]">
            <span className="font-medium text-ink"><span className="tabular">{completed}</span> of {total} completed</span>
            <span className="text-ink-3 tabular">{pct}%</span>
          </div>
          <Milestones completed={completed} split={split} />
          <p className="mt-2 text-[13px] text-ink-3 tabular">
            {/* What still needs a person: unclaimed juz first, then juz held for people who haven't joined. */}
            {open === 0 && waiting === 0
              ? (left === 0 ? `Every ${word} read` : `Every ${word} has a reader`)
              : [open > 0 && <span key="o" className="font-medium text-ink-2">{open} unclaimed</span>, waiting > 0 && `${waiting} waiting to join`].filter(Boolean).reduce<React.ReactNode[]>((a, x, i) => (i ? [...a, ' · ', x] : [x]), [])}
            {reading > 0 && <span className="sr-only">, {reading} being read</span>}
          </p>
        </div>
      </div>
    </section>
  );
}

function MyJuzRow({ j, split, code, busy, compact, onComplete, onUndo }: { j: Assignment; split: SplitBy; code: string; busy: boolean; compact?: boolean; onComplete: () => void; onUndo: () => void }) {
  const n = j.juz_number;
  const label = partLabel(split, n), name = partName(split, n), href = readHref(split, n, code);
  const { total, word, pages } = unitOf(split);
  if (j.status === 'completed') {
    return (
      <li className={cn('flex items-center gap-3 p-3 pr-2', compact ? 'py-2.5' : 'rounded-[22px] bg-card shadow-[var(--shadow-card)]')}>
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-on-ink"><CheckIcon /></span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{label} · done</p>
          <p className="truncate text-[13px] text-ink-3">{split === 'hizb' ? `${partPlace(split, n)} · ${name}` : name}</p>
        </div>
        <Button variant="ghost" size="sm" disabled={busy} onClick={onUndo}>Undo</Button>
      </li>
    );
  }
  if (compact) {
    return (
      <li className="flex items-center gap-3 px-3 py-2.5 pr-2">
        <StarNumber n={n} size={44} />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{label}</p>
          <p className="truncate text-[13px] text-ink-3">{split === 'hizb' ? `${partPlace(split, n)} · ${name}` : name}</p>
        </div>
        <Link href={href} className={buttonClass('secondary', 'sm')}>Read</Link>
        <button type="button" disabled={busy} onClick={onComplete} aria-label={`Mark ${word} ${n} complete`}
          className="grid size-10 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink disabled:opacity-50">
          <CheckIcon className="size-4" />
        </button>
      </li>
    );
  }
  return (
    <li className="hero-band relative isolate overflow-hidden rounded-[26px] p-5 text-white shadow-[0_14px_30px_-16px_rgb(20_20_20/0.6)]">
      {/* A lantern hangs in the corner, as on the reading page this card opens. */}
      <Lantern aria-hidden className="pointer-events-none absolute -top-20 left-[52%] -z-10 h-[170px] w-[51px] -translate-x-1/2 text-white opacity-[0.09]" />
      <div className="flex items-center justify-between gap-3 text-[13px]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 font-medium">
          <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-white" />Reading now
        </span>
        <span className="text-white/60">Claimed {timeAgo(j.claimed_at ?? new Date().toISOString())}</span>
      </div>
      <div className="mt-5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate font-display text-[30px] leading-[1.05] font-semibold tracking-[-0.03em]">{name}</p>
          <p className="mt-1.5 text-[14px] text-white/60">{split === 'hizb' ? `Hizb ${n} of ${total} · ${partPlace(split, n).toLowerCase()}` : `Juz ${n} of ${total}`} · about {pages} pages</p>
        </div>
        <Medal label={n} caption={word} size={76} />
      </div>
      <div className="mt-5 flex gap-2">
        <Link href={href} className="inline-flex h-13 flex-1 items-center justify-center gap-2 rounded-full bg-white text-[15px] font-medium text-ink transition-transform duration-150 active:scale-[0.97]">
          <BookIcon className="size-4" />Continue reading
        </Link>
        <button type="button" disabled={busy} onClick={onComplete} aria-label={`Mark ${word} ${n} complete`}
          className="inline-flex h-13 items-center gap-1.5 rounded-full bg-[#2a2a2a] px-5 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)] text-[15px] font-medium transition-[transform,background-color] duration-150 hover:bg-[#333] active:scale-[0.97] disabled:opacity-50">
          <CheckIcon className="size-4" />Done
        </button>
      </div>
    </li>
  );
}

function JuzSheet({
  a, split, open, owner, me, isOrganiser, circleActive, busy, code, onClose, onClaim, onComplete, onUncomplete, onRelease, members, juz, onAssign,
}: {
  split: SplitBy; members: Member[]; juz: Assignment[]; onAssign: (n: number, m: Member) => void;
  a?: Assignment; open: boolean; owner?: Member; me?: Member; isOrganiser: boolean; circleActive: boolean; busy: boolean; code: string;
  onClose: () => void; onClaim: (n: number) => void; onComplete: (n: number) => void; onUncomplete: (n: number) => void; onRelease: (n: number) => void;
}) {
  const [picking, setPicking] = useState(false);
  const j = a;
  if (!j) return null;
  const n = j.juz_number;
  const { word } = unitOf(split);
  const label = partLabel(split, n), name = partName(split, n);
  const overline = split === 'hizb' ? `${label} · ${partPlace(split, n).toLowerCase()} · ${name}` : `${label} · ${name}`;
  const mine = !!me && j.participant_id === me.id;
  const canAssign = isOrganiser && circleActive && j.status !== 'completed';
  const assignButton = canAssign && (
    <Button variant="secondary" size="lg" disabled={busy} onClick={() => setPicking(true)}>
      {j.status === 'available' ? 'Assign to a reader' : 'Give it to another reader'}
    </Button>
  );

  if (picking) {
    const others = members.filter((m) => m.id !== j.participant_id && m.status === 'active');
    return (
      <Sheet open={open} onOpenChange={(o) => !o && onClose()} overline={overline} title="Who should read it?"
        description={j.status === 'in_progress' ? `${owner?.display_name ?? 'The current reader'} will no longer have it.` : `They’ll see it as their ${word} straight away.`}>
        <ul className="-mx-2 flex max-h-[46dvh] flex-col gap-1 overflow-y-auto px-2">
          {others.map((m) => {
            const theirs = juz.filter((x) => x.participant_id === m.id);
            const reading = theirs.filter((x) => x.status === 'in_progress').map((x) => x.juz_number);
            const done = theirs.filter((x) => x.status === 'completed').length;
            const sub = [reading.length ? `Reading ${reading.join(', ')}` : 'Not reading anything', done ? `${done} done` : ''].filter(Boolean).join(' · ');
            return (
              <li key={m.id}>
                <button type="button" disabled={busy} onClick={() => onAssign(n, m)}
                  className="flex w-full items-center gap-3 rounded-[18px] bg-paper-2/70 px-3 py-2.5 text-left transition-[background-color,transform] duration-150 hover:bg-sand/70 active:scale-[0.98] disabled:opacity-50">
                  <Avatar name={m.display_name} colors={personHue(m.id)} size={36} ring={false} className={cn(m.status === 'invited' && 'opacity-45')} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium break-words line-clamp-3"><bdi>{m.display_name}</bdi>{m.id === me?.id && <span className="font-normal text-ink-3"> (you)</span>}</span>
                    <span className="block truncate text-[13px] text-ink-3">{sub}</span>
                  </span>
                  <span aria-hidden className="text-ink-3">→</span>
                </button>
              </li>
            );
          })}
        </ul>
        {others.length === 0 && <p className="text-[15px] text-ink-2">No one else has joined yet. Invite your circle first.</p>}
        <Button variant="ghost" className="mt-3 w-full" onClick={() => setPicking(false)}>Back</Button>
      </Sheet>
    );
  }

  const status = j.status === 'completed' ? 'Completed' : j.status === 'in_progress' ? (owner?.status === 'invited' ? 'Waiting' : 'Being read') : 'Open';
  const reader = mine ? 'You' : owner ? owner.display_name : '—';
  const when = j.status === 'completed' && j.completed_at ? timeAgo(j.completed_at) : j.status === 'in_progress' && j.claimed_at ? timeAgo(j.claimed_at) : '—';

  let title: React.ReactNode, description: React.ReactNode, body: React.ReactNode;
  // Names sit in their own direction, so an Arabic name doesn't reorder the sentence around it.
  const who = (m?: Member) => (m ? <bdi>{m.display_name}</bdi> : null);
  if (!circleActive) {
    title = j.status === 'completed' ? 'Completed' : 'Not read'; description = j.status === 'completed' ? <>Completed by {mine ? 'you' : who(owner) ?? 'a reader'}.</> : 'This khatm is complete.';
    body = <Button variant="secondary" className="w-full" onClick={onClose}>Close</Button>;
  } else if (j.status === 'available') {
    title = `Claim this ${word}?`; description = 'Your name will show on it so the circle knows you’re reading it. You can release it later.';
    body = (
      <div className="grid gap-2.5">
        <Button size="lg" disabled={busy} onClick={() => onClaim(n)}>Claim {word} {n}</Button>
        {assignButton}
        <Button variant="ghost" onClick={onClose}>Not now</Button>
      </div>
    );
  } else if (j.status === 'in_progress' && mine) {
    title = 'Finished reading?'; description = 'Marking it complete adds it to the circle’s progress. You can undo this.';
    body = (
      <div className="grid gap-2.5">
        <Button size="lg" disabled={busy} onClick={() => onComplete(n)}><CheckIcon />Yes, I finished it</Button>
        <Link href={readHref(split, n, code)} className={buttonClass('secondary', 'lg')}>Read {word} {n}</Link>
        {assignButton}
        <Button variant="ghost" className="text-danger hover:text-danger" disabled={busy} onClick={() => onRelease(n)}>Release it for someone else</Button>
      </div>
    );
  } else if (j.status === 'in_progress' && owner?.status === 'invited') {
    title = <>Waiting for {who(owner)}</>; description = <>This {word} is set aside for {who(owner)}, who hasn’t joined yet.</>;
    body = (
      <div className="grid gap-2.5">
        {assignButton}
        {isOrganiser && <Button variant="danger" disabled={busy} onClick={() => onRelease(n)}>Open it for anyone</Button>}
        <Button variant="ghost" onClick={onClose}>Close</Button>
      </div>
    );
  } else if (j.status === 'in_progress') {
    title = <>{who(owner) ?? 'Someone'} is reading this</>; description = 'You can read along any time.';
    body = (
      <div className="grid gap-2.5">
        <Link href={readHref(split, n, code)} className={buttonClass('secondary', 'lg')}>Read along</Link>
        {assignButton}
        {isOrganiser && <Button variant="danger" disabled={busy} onClick={() => onRelease(n)}>Release from {owner?.display_name ?? 'them'}</Button>}
        <Button variant="ghost" onClick={onClose}>Close</Button>
      </div>
    );
  } else {
    title = 'Completed, alhamdulillah'; description = <>{mine ? 'You' : who(owner) ?? 'A reader'} finished {split === 'hizb' ? label : name}{j.completed_at ? ` ${timeAgo(j.completed_at)}` : ''}.</>;
    body = (
      <div className="grid gap-2.5">
        {mine && <Button variant="secondary" disabled={busy} onClick={() => onUncomplete(n)}>Undo, I’m still reading</Button>}
        <Button variant="ghost" onClick={onClose}>Close</Button>
      </div>
    );
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} overline={overline} title={title} description={description}>
      <dl className="-mt-1 mb-6 grid grid-cols-[auto_minmax(0,1fr)_auto] divide-x divide-line rounded-[18px] bg-paper-2/70 py-3 text-center">
        <div className="px-3"><dt className="text-[12px] text-ink-3">Status</dt><dd className="mt-0.5 text-[15px] leading-snug font-medium break-words">{status}</dd></div>
        <div className="px-2"><dt className="text-[12px] text-ink-3">Reader</dt><dd className="mt-0.5 text-[15px] leading-snug font-medium break-words line-clamp-2"><bdi>{reader}</bdi></dd></div>
        <div className="px-3"><dt className="text-[12px] text-ink-3">{j.status === 'completed' ? 'Finished' : 'Claimed'}</dt><dd className="mt-0.5 text-[15px] leading-snug font-medium break-words">{when}</dd></div>
      </dl>
      {body}
    </Sheet>
  );
}

function Readers({
  split, members, juz, me, isOrganiser, active, onNudge, onInvite,
}: { split: SplitBy; members: Member[]; juz: Assignment[]; me?: Member; isOrganiser: boolean; active: boolean; onNudge: (m: Member, juz: number) => void; onInvite: () => void }) {
  return (
    <section aria-labelledby="readers" className="mt-10">
      <div className="flex items-center justify-between gap-4">
        <h2 id="readers" className="font-display text-[21px] font-semibold tracking-[-0.01em] text-ink">Readers <span className="font-normal text-ink-3 tabular">{members.filter((m) => m.status === 'active').length}</span></h2>
        <Button variant="secondary" size="sm" onClick={onInvite}>Invite</Button>
      </div>
      <ul className="mt-3 divide-y divide-line overflow-hidden rounded-[22px] bg-card shadow-[var(--shadow-card)]">
        {members.map((m) => {
          const theirs = juz.filter((j) => j.participant_id === m.id);
          const pending = theirs.find((j) => j.status === 'in_progress');
          return (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={m.display_name} colors={personHue(m.id)} size={36} ring={false} className={cn(m.status === 'invited' && 'opacity-45')} />
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words line-clamp-3"><bdi>{m.display_name}</bdi>{m.id === me?.id && <span className="font-normal text-ink-3"> (you)</span>}{m.role === 'organiser' && <span className="ml-1.5 rounded-full bg-olive-tint px-1.5 py-0.5 text-[11px] font-medium text-olive">Organiser</span>}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {m.status === 'invited' && <span className="text-[13px] text-ink-3">Hasn’t joined yet ·</span>}
                  {theirs.length === 0 && <span className="text-[13px] text-ink-3">No {unitOf(split).word} yet</span>}
                  {/* Runs of juz in the same state collapse into one chip, e.g. 1–10, so a long share stays one line. */}
                  {juzRuns(theirs).map((run) => {
                    const c = m.id === me?.id ? MINE : TILE;
                    return (
                      <span key={run.from} className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[12px] font-semibold tabular"
                        style={run.done ? { background: TILE.solid, color: TILE.on } : { background: c.tint, color: c.deep, boxShadow: `inset 0 0 0 1px ${c.tintLine}` }}>
                        {run.done && <CheckIcon className="size-3" />}{run.from === run.to ? run.from : `${run.from}–${run.to}`}
                      </span>
                    );
                  })}
                </div>
              </div>
              {isOrganiser && active && pending && m.id !== me?.id && m.status === 'active' && (
                <Button variant="secondary" size="sm" onClick={() => onNudge(m, pending.juz_number)}>Nudge</Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function activityVerb(a: Activity, split: SplitBy, byId: Map<string, Member>, meId?: string) {
  const n = a.juz_number;
  const w = unitOf(split).word;
  switch (a.activity_type) {
    case 'juz_assigned': {
      const id = (a.metadata as { assignee_id?: string } | null)?.assignee_id;
      const who = id === meId ? 'you' : byId.get(id ?? '')?.display_name ?? 'a reader';
      return `gave ${w} ${n} to ${who}`;
    }
    case 'circle_created': return 'started the circle';
    case 'participant_joined': return 'joined';
    case 'participant_left': return 'left the circle';
    case 'organiser_changed': {
      const m = a.metadata as { heir_id?: string; heir_name?: string } | null;
      return `handed the circle to ${m?.heir_id === meId ? 'you' : byId.get(m?.heir_id ?? '')?.display_name ?? m?.heir_name ?? 'another reader'}`;
    }
    case 'juz_claimed': return `claimed ${w} ${n}`;
    case 'juz_completed': return `completed ${w} ${n}`;
    case 'juz_uncompleted': return `reopened ${w} ${n}`;
    case 'juz_released': return `released ${w} ${n}`;
    case 'juz_reassigned': return `opened ${w} ${n} for someone else`;
    case 'circle_reopened': return 'reopened the circle';
    default: return 'updated the circle';
  }
}

function sharedOutText(a: Activity, split: SplitBy) {
  const m = a.metadata as { member_name?: string; juz?: number[] };
  const list = m.juz ?? [];
  const W = unitOf(split).Word;
  const label = list.length > 1 && list[list.length - 1] - list[0] === list.length - 1 ? `${W} ${list[0]}–${list[list.length - 1]}` : `${W} ${list.join(', ')}`;
  return `${label} ${list.length > 1 ? 'were' : 'was'} shared out because ${m.member_name ?? 'someone'} hadn’t joined`;
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function Feed({ split, activity, byId, meId, circleName }: { split: SplitBy; activity: Activity[]; byId: Map<string, Member>; meId?: string; circleName: string }) {
  const [now] = useState(() => new Date());
  if (!activity.length) return null;
  const items = activity.slice(0, 12);
  const groups = [
    { label: 'Today', items: items.filter((a) => sameDay(new Date(a.created_at), now)) },
    { label: 'Earlier', items: items.filter((a) => !sameDay(new Date(a.created_at), now)) },
  ].filter((g) => g.items.length);
  return (
    <section aria-labelledby="activity" className="mt-10">
      <h2 id="activity" className="font-display text-[21px] font-semibold tracking-[-0.01em] text-ink">Activity</h2>
      {groups.map((g) => (
        <div key={g.label} className="mt-4">
          <h3 className="text-[13px] font-medium text-ink-3">{g.label}</h3>
          <ol className="mt-1 flex flex-col">
            <AnimatePresence initial={false}>
              {g.items.map((a) => {
                const member = byId.get(a.actor_id ?? '');
                const actor = a.actor_id === meId ? 'You' : member?.display_name ?? (a.metadata as { member_name?: string } | null)?.member_name ?? 'Someone';
                const done = a.activity_type === 'juz_completed';
                return (
                  <motion.li key={a.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
                    className="flex items-center gap-3 py-2.5">
                    {a.activity_type === 'juz_shared_out'
                      ? <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-paper-2 text-ink-2"><ShareOutIcon /></span>
                      : a.activity_type === 'circle_completed'
                      ? <Medal label="30" size={34} gold className="shrink-0" />
                      : (
                        <span className="relative shrink-0">
                          <Avatar name={member?.display_name ?? (a.metadata as { member_name?: string } | null)?.member_name ?? '?'} colors={personHue(a.actor_id ?? '')} size={32} ring={false} />
                          {done && <GoldBadge className="absolute -right-1 -bottom-1" />}
                        </span>
                      )}
                    <p className="min-w-0 flex-1 text-[15px] leading-snug text-ink-2">
                      {a.activity_type === 'juz_shared_out'
                        ? <>{sharedOutText(a, split)}</>
                        : a.activity_type === 'circle_completed'
                        ? <><span className="font-medium text-ink">{circleName}</span><span className="block font-semibold" style={{ color: GOLD.text }}>Khatm complete, alhamdulillah</span></>
                        : <><span className="font-medium text-ink">{actor}</span> {activityVerb(a, split, byId, meId)}</>}
                      <time dateTime={a.created_at} className="ml-1.5 text-[13px] text-ink-3 tabular">{timeAgo(a.created_at)}</time>
                    </p>
                    {a.juz_number && a.activity_type !== 'juz_shared_out' && (
                      <span aria-hidden>{done ? <StarNumber n={a.juz_number} size={34} gold /> : <StarNumber n={a.juz_number} size={34} fill={TILE.tint} color={TILE.deep} />}</span>
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ol>
        </div>
      ))}
    </section>
  );
}

function NudgeSheet({ split, target, onClose, onSend, busy }: { split: SplitBy; target: { member: Member; juz: number; open: boolean } | null; onClose: () => void; onSend: (m: Member, message: string) => void; busy: boolean }) {
  const t = target;
  const [draft, setDraft] = useState<{ key: string; text: string }>({ key: '', text: '' });
  if (!t) return null;
  const key = `${t.member.id}:${t.juz}`;
  const fallback = `Assalamu alaikum ${shortName(t.member.display_name)}, a gentle reminder about ${unitOf(split).word} ${t.juz}. May Allah make it easy for you.`;
  const text = draft.key === key ? draft.text : fallback;
  return (
    <Sheet open={t.open} onOpenChange={(o) => !o && onClose()} title={`Nudge ${t.member.display_name}`} description="They’ll see this the next time they open the circle. Only they can see it, and you can send one a day.">
      <label htmlFor="nudge" className="sr-only">Message</label>
      <textarea id="nudge" rows={4} value={text} maxLength={300} onChange={(e) => setDraft({ key, text: e.target.value })} className={cn(boxInputClass, 'resize-none leading-relaxed')} />
      <div className="mt-4 grid gap-2.5">
        <Button size="lg" disabled={busy || !text.trim()} onClick={() => onSend(t.member, text.trim())}>{busy ? <><Spinner />Sending</> : 'Send reminder'}</Button>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </Sheet>
  );
}

function Toasts({ toasts, dismiss, hold }: { toasts: Toast[]; dismiss: (id: number) => void; hold: (on: boolean) => void }) {
  const reduce = useReducedMotion();
  return (
    <div aria-live="polite" onPointerEnter={() => hold(true)} onPointerLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)} className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} layout initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, transition: { duration: 0.15 } }} transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={cn('on-dark pointer-events-auto flex w-full max-w-[440px] items-center gap-3 rounded-2xl py-3 pr-2 pl-4 text-[15px] shadow-[var(--shadow-pop)]', t.tone === 'error' ? 'bg-danger-solid text-white' : 'bg-ink text-paper')}>
            <span className="flex-1">{t.text}</span>
            {t.action && (
              <button type="button" className="rounded-xl px-3 py-1.5 text-sm font-semibold text-sand hover:bg-white/10" onClick={() => { dismiss(t.id); t.action!.run(); }}>{t.action.label}</button>
            )}
            {t.tone === 'error' && (
              <button type="button" aria-label="Dismiss" className="grid size-9 shrink-0 place-items-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white" onClick={() => dismiss(t.id)}>
                <svg viewBox="0 0 16 16" aria-hidden className="size-4"><path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** The loading state, shaped like the screen it becomes: the dark band, the progress card over its edge, the grid. */
export function CircleSkeleton() {
  return (
    <div className="mx-auto max-w-[640px] px-4 sm:px-6" aria-busy="true" aria-label="Loading circle">
      <div className="hero-band bleed flex flex-col items-center px-6 pt-24 pb-32">
        <div className="h-8 w-44 animate-pulse rounded-full bg-white/[0.08]" />
        <div className="mt-5 h-9 w-56 animate-pulse rounded-xl bg-white/[0.1]" />
        <div className="mt-4 h-6 w-36 animate-pulse rounded-full bg-white/[0.06]" />
      </div>
      <div className="relative -mt-16 h-[220px] rounded-[26px] bg-card shadow-[var(--shadow-pop)]">
        <Medal label="30" caption="juz" size={84} className="absolute -top-11 left-1/2 -translate-x-1/2 opacity-90" />
      </div>
      <div className="mt-10 grid animate-pulse grid-cols-6 gap-2.5 lg:grid-cols-10">
        {JUZ.map((n) => <div key={n} className="aspect-square rounded-[14px] bg-paper-2" />)}
      </div>
    </div>
  );
}

function Problem({ title, body, retry }: { title: string; body: string; retry?: boolean }) {
  return (
    <div className="mx-auto max-w-[480px] px-5">
      <BandHeader art={<BandArt kind="arches" />} title={title} />
      <div className="relative -mt-14 rounded-[26px] bg-card p-6 shadow-[var(--shadow-pop)]">
        <p className="text-[16px] leading-relaxed text-ink-2">{body}</p>
        <div className="mt-5 flex flex-wrap gap-2">
        {retry && <Button onClick={() => location.reload()}>Try again</Button>}
          <Link href="/" className={buttonClass('secondary')}>Go home</Link>
        </div>
      </div>
    </div>
  );
}

/** Consecutive juz in the same state, as ranges: [1,2,3,5] → 1–3, 5. */
function juzRuns(list: Assignment[]) {
  const sorted = [...list].sort((a, b) => a.juz_number - b.juz_number);
  const runs: { from: number; to: number; done: boolean }[] = [];
  for (const j of sorted) {
    const done = j.status === 'completed', last = runs[runs.length - 1];
    if (last && last.to === j.juz_number - 1 && last.done === done) last.to = j.juz_number;
    else runs.push({ from: j.juz_number, to: j.juz_number, done });
  }
  return runs;
}

/**
 * Your whole share at a glance when you hold several juz: how many are done, and a
 * tile for each. Tapping a tile opens its sheet, which has Read and Done, so the rows don't
 * repeat the same two buttons fifteen times.
 */
function YourShare({ mine, split, current, onOpen }: { mine: Assignment[]; split: SplitBy; current: number; onOpen: (n: number) => void }) {
  const { word } = unitOf(split);
  const sorted = [...mine].sort((a, b) => a.juz_number - b.juz_number);
  const done = sorted.filter((j) => j.status === 'completed').length;
  return (
    <div className="rounded-[22px] bg-card p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-medium">Your share <span className="font-normal text-ink-3 tabular">· {sorted.length} {word}</span></p>
        <p className="shrink-0 text-[13px] text-ink-2 tabular"><span className="font-semibold text-ink">{done}</span> of {sorted.length} done</p>
      </div>
      <div aria-hidden className="mt-2.5 h-1 overflow-hidden rounded-full bg-paper-2">
        <div className="h-full rounded-full bg-ink transition-[width] duration-500 ease-out" style={{ width: `${(done / sorted.length) * 100}%` }} />
      </div>
      <ul className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-8">
        {sorted.map((j) => {
          const isDone = j.status === 'completed', isCurrent = j.juz_number === current && !isDone;
          return (
            <li key={j.juz_number}>
              <button type="button" onClick={() => onOpen(j.juz_number)}
                aria-label={`${partLabel(split, j.juz_number)}, ${partName(split, j.juz_number)}, ${isDone ? 'done' : isCurrent ? 'reading now' : 'to read'}`}
                className={cn('relative grid aspect-square w-full place-items-center rounded-[14px] font-display text-[16px] font-semibold tabular transition-[transform,background-color] duration-150 active:scale-[0.95]',
                  isDone ? 'bg-ink text-on-ink' : isCurrent ? 'bg-card text-ink shadow-[0_0_0_2px_var(--color-ink)]' : 'bg-paper-2 text-ink hover:bg-sand')}>
                {j.juz_number}
                {isDone && <GoldBadge className="absolute -top-1 -right-1" />}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[12px] text-ink-3">Tap a {word} to read it or mark it done.</p>
    </div>
  );
}

/** A quarter, half, three quarters and the khatm: medals along the progress line, silver as each is reached, gold at the end. */
function milestones(split: SplitBy) {
  const { total, word } = unitOf(split);
  const q = (f: number) => Math.round(total * f);
  return [
    { at: q(0.25), mark: '¼', name: 'A quarter', note: `${q(0.25)} ${word}`, cheer: 'A quarter of the Qur’an, mashallah.' },
    { at: q(0.5), mark: '½', name: 'Halfway', note: `${q(0.5)} ${word}`, cheer: 'Halfway there, mashallah.' },
    { at: q(0.75), mark: '¾', name: 'Three quarters', note: `${q(0.75)} ${word}`, cheer: 'Three quarters done, mashallah.' },
    { at: total, mark: String(total), name: 'The khatm', note: 'Khatm', cheer: '' },
  ];
}

const STAR = '20,1 25.56,6.56 33.44,6.56 33.44,14.44 39,20 33.44,25.56 33.44,33.44 25.56,33.44 20,39 14.44,33.44 6.56,33.44 6.56,25.56 1,20 6.56,14.44 6.56,6.56 14.44,6.56';

function Milestones({ completed, split }: { completed: number; split: SplitBy }) {
  const { total, word } = unitOf(split);
  const MILESTONES = milestones(split);
  const reduce = useReducedMotion();
  // Medals reached while this screen is open pop in; ones reached before simply sit there.
  const [seen] = useState(completed);
  return (
    <div className="mt-3 px-[15px]">
      <div className="relative h-[34px]">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-paper-2" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed} aria-label={`${unitOf(split).Word} completed`}>
          <div className="h-full rounded-full bg-ink transition-[width] duration-700 ease-out" style={{ width: `${(completed / total) * 100}%` }} />
        </div>
        {MILESTONES.map((m) => {
          const reached = completed >= m.at;
          return (
            <span key={m.at} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(m.at / total) * 100}%` }}>
              {reached ? (
                <motion.span className="block" initial={reduce || seen >= m.at ? false : { scale: 0.3, rotate: -45 }} animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 15 }}>
                  <Medal label={m.mark} size={34} gold={m.at === total} />
                </motion.span>
              ) : (
                <span className="relative grid size-[30px] place-items-center">
                  <svg viewBox="0 0 40 40" aria-hidden className="absolute inset-0 size-full">
                    <polygon points={STAR} fill="var(--color-card)" stroke="var(--color-line-2)" strokeWidth="2.2" strokeLinejoin="round" />
                  </svg>
                  <span className="relative font-display text-[11px] font-semibold text-ink-3 tabular">{m.mark}</span>
                </span>
              )}
            </span>
          );
        })}
      </div>
      <ul className="relative mt-1 h-4 text-[11px] text-ink-3" aria-label="Milestones">
        {MILESTONES.map((m) => (
          <li key={m.at} className={cn('absolute -translate-x-1/2 whitespace-nowrap tabular', completed >= m.at && 'font-medium text-ink-2')} style={{ left: `${(m.at / total) * 100}%` }}>
            {m.note}<span className="sr-only">: {m.name}, {completed >= m.at ? 'reached' : `${m.at - completed} ${word} to go`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The circle's short code, always in sight, so anyone can read it out. Tap to copy. */
function BandCode({ code }: { code: string }) {
  const { state, copy } = useCopyCode(code);
  return (
    <button type="button" onClick={copy} aria-label={`Copy circle code ${showJoinCode(code)}`}
      className="mx-auto mt-4 flex min-h-11 items-center gap-2.5 rounded-full bg-white/10 px-4 text-[14px] text-white/70 transition-colors duration-150 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
      <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'blocked' ? 'Couldn’t copy' : 'Circle code'}</span>
      <span className="font-mono text-[15px] font-semibold tracking-[0.08em] text-white">{showJoinCode(code)}</span>
    </button>
  );
}
