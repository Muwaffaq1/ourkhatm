'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Calendar } from '@/components/calendar';
import { Sheet } from '@/components/sheet';
import { Avatar, Button, Field, Spinner, cn, inputClass } from '@/components/ui';
import { personHue, unitOf } from '@/lib/juz';
import { shortName, targetText } from '@/lib/format';
import { errorMessage, rpc, type Circle, type Member } from '@/lib/khatm/client';

type Action = 'edit' | 'delete' | 'leave' | 'handover';

/**
 * The "More" button in the circle header. The organiser can edit the circle, hand it
 * to another reader and leave, or delete it; everyone else can leave it. Opens a stacked action sheet: floating rows
 * with a detached Cancel.
 */
export function CircleMenu({
  circle, isOrganiser, organiserName, myOpenJuz, readers, completed, others, onSaved, onGone,
}: {
  circle: Circle; isOrganiser: boolean; organiserName?: string; myOpenJuz: number[]; readers: number; completed: number;
  /** Readers who have joined, other than you: who the circle can be handed to. */
  others: Member[];
  onSaved: () => void; onGone: (what: 'deleted' | 'left') => void;
}) {
  const [menu, setMenu] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const pick = (a: Action) => { setMenu(false); setTimeout(() => setAction(a), 160); };
  const close = (o: boolean) => { if (!o) setAction(null); };

  return (
    <>
      <button type="button" onClick={() => setMenu(true)} aria-label="Circle options"
        className="grid size-10 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        <svg viewBox="0 0 20 20" aria-hidden className="size-5"><circle cx="4.5" cy="10" r="1.6" fill="currentColor" /><circle cx="10" cy="10" r="1.6" fill="currentColor" /><circle cx="15.5" cy="10" r="1.6" fill="currentColor" /></svg>
      </button>

      <Dialog.Root open={menu} onOpenChange={setMenu}>
        <Dialog.Portal>
          <Dialog.Overlay className="sheet-overlay fixed inset-0 z-40 bg-[rgb(23_37_31/0.42)]" />
          <Dialog.Content className="sheet fixed inset-x-2 bottom-2 z-50 mx-auto flex max-w-[420px] flex-col gap-2 safe-b outline-none sm:bottom-auto sm:top-1/2">
            <Dialog.Title className="sr-only">Circle options</Dialog.Title>
            <Dialog.Description className="sr-only">{circle.name}</Dialog.Description>
            <div className="overflow-hidden rounded-[24px] bg-card shadow-[var(--shadow-pop)]">
              <p className="truncate border-b border-line px-5 py-3 text-center text-[13px] text-ink-3">{circle.name}</p>
              {isOrganiser ? (
                <>
                  <MenuRow onClick={() => pick('edit')} icon={<PencilIcon />}>Edit circle</MenuRow>
                  <MenuRow onClick={() => pick('handover')} icon={<LeaveIcon />}>Hand over and leave</MenuRow>
                  <MenuRow onClick={() => pick('delete')} icon={<TrashIcon />} danger>Delete circle</MenuRow>
                </>
              ) : (
                <>
                  <MenuRow onClick={() => pick('leave')} icon={<LeaveIcon />} danger>Leave circle</MenuRow>
                  {/* Readers see no edit options, so say who has them, and how to get back in as them. */}
                  <div className="border-t border-line px-5 py-3.5 text-[13px] leading-snug text-ink-3">
                    <p>Only {organiserName ? <><bdi className="font-medium text-ink-2">{organiserName}</bdi>, who started this circle,</> : 'the person who started this circle'} can edit it.</p>
                    <p className="mt-1">Started it on another device? <Link href="/recover" className="font-medium text-ink underline underline-offset-2 hover:no-underline">Restore your circles</Link></p>
                  </div>
                </>
              )}
            </div>
            <Dialog.Close className="h-14 rounded-[24px] bg-card text-[16px] font-semibold text-ink shadow-[var(--shadow-pop)] transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-ink">
              Cancel
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {isOrganiser && <EditSheet open={action === 'edit'} onOpenChange={close} circle={circle} onSaved={() => { setAction(null); onSaved(); }} />}
      {isOrganiser && <DeleteSheet open={action === 'delete'} onOpenChange={close} circle={circle} readers={readers} completed={completed} onDone={() => onGone('deleted')} />}
      {isOrganiser && <HandOverSheet open={action === 'handover'} onOpenChange={close} circle={circle} others={others} myOpenJuz={myOpenJuz}
        onDelete={() => { setAction(null); setTimeout(() => setAction('delete'), 160); }} onDone={() => onGone('left')} />}
      {!isOrganiser && <LeaveSheet open={action === 'leave'} onOpenChange={close} circle={circle} myOpenJuz={myOpenJuz} onDone={() => onGone('left')} />}
    </>
  );
}

function MenuRow({ children, icon, danger, onClick }: { children: React.ReactNode; icon: React.ReactNode; danger?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cn('flex h-14 w-full items-center gap-3 border-b border-line px-5 text-left text-[16px] font-medium last:border-b-0 transition-colors hover:bg-paper-2 focus-visible:bg-paper-2 focus-visible:outline-none',
        danger ? 'text-danger' : 'text-ink')}>
      <span aria-hidden className="grid size-5 place-items-center">{icon}</span>
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ Edit */

function EditSheet({ open, onOpenChange, circle, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; circle: Circle; onSaved: () => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Edit circle" className="max-h-[calc(100dvh-8px)] overflow-y-auto">
      {/* Remount on open so the form starts from the circle as it is now. */}
      {open && <EditForm circle={circle} onSaved={onSaved} onCancel={() => onOpenChange(false)} />}
    </Sheet>
  );
}

function EditForm({ circle, onSaved, onCancel }: { circle: Circle; onSaved: () => void; onCancel: () => void }) {
  const [name, setName] = useState(circle.name);
  const [note, setNote] = useState(circle.description ?? '');
  const [date, setDate] = useState<string | null>(circle.target_date);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [todayIso] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });

  // Keep "27th night" or "Eid" while the date is unchanged; a new date is a custom one.
  const label = !date ? null : date === circle.target_date ? circle.target_label : 'custom';
  const nameError = !name.trim() ? 'Give your circle a name.' : name.trim().length > 80 ? 'Keep it under 80 characters.' : undefined;
  const noteError = note.trim().length > 500 ? 'Keep it under 500 characters.' : undefined;
  const [tried, setTried] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || noteError) return;
    setSaving(true); setError(undefined);
    try {
      await rpc('update_circle', { p_circle: circle.id, p_name: name.trim(), p_description: note.trim() || null, p_target_date: date, p_target_label: label });
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally { setSaving(false); }
  };

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4 pb-6">
      <Field id="edit-name" label="Circle name" error={tried ? nameError : undefined}>
        <input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" className={inputClass}
          aria-invalid={tried && !!nameError} aria-describedby={tried && nameError ? 'edit-name-error' : undefined} />
      </Field>
      <Field id="edit-note" label="A note for your circle (optional)" error={noteError}>
        <textarea id="edit-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={cn(inputClass, 'resize-none leading-relaxed')}
          aria-invalid={!!noteError} aria-describedby={noteError ? 'edit-note-error' : undefined} />
      </Field>

      <div className="rounded-2xl bg-card px-4 py-3 shadow-[0_0_0_1px_var(--color-line-2)]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-ink-3">Aim to finish by</p>
            <p className="mt-0.5 text-[16px] text-ink">{targetText(label, date) ?? 'No date set'}</p>
          </div>
          <div className="flex shrink-0 gap-1">
            {date && !picking && <button type="button" onClick={() => setDate(null)} className="rounded-full px-3 py-2 text-[14px] text-ink-2 hover:bg-paper-2">Remove</button>}
            <button type="button" onClick={() => setPicking((p) => !p)} aria-expanded={picking}
              className="rounded-full bg-paper-2 px-3.5 py-2 text-[14px] font-medium text-ink hover:bg-sand">{picking ? 'Done' : date ? 'Change' : 'Set a date'}</button>
          </div>
        </div>
        {picking && (
          <div className="mt-3">
            <Calendar id="edit-date" value={date ?? undefined} min={todayIso} onChange={(d) => setDate(d)} />
          </div>
        )}
      </div>

      {error && <p role="alert" className="rounded-2xl bg-clay-tint px-4 py-3 text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>Cancel</Button>
        <Button type="submit" className="flex-1" disabled={saving}>{saving ? <><Spinner /> Saving</> : 'Save changes'}</Button>
      </div>
    </form>
  );
}

/* ---------------------------------------------------------------- Delete */

function DeleteSheet({ open, onOpenChange, circle, readers, completed, onDone }: {
  open: boolean; onOpenChange: (o: boolean) => void; circle: Circle; readers: number; completed: number; onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const safe = useRef<HTMLButtonElement>(null);
  const go = async () => {
    setBusy(true); setError(undefined);
    try { await rpc('delete_circle', { p_circle: circle.id }); onDone(); }
    catch (err) { setError(errorMessage(err)); setBusy(false); }
  };
  return (
    <Sheet open={open} onOpenChange={(o) => { if (!busy) { setError(undefined); onOpenChange(o); } }} initialFocus={safe} overline="Delete circle" title={`Delete “${circle.name}”?`}
      description="This removes the circle for everyone. It can’t be undone.">
      <ul className="flex flex-col gap-2 rounded-2xl bg-paper-2 px-4 py-3.5 text-[15px] text-ink-2">
        <li className="flex gap-2.5"><Dot />{readers > 1 ? `${readers - 1 === 1 ? 'The 1 other reader loses' : `The ${readers - 1} other readers lose`} access, and the invite link stops working.` : 'The invite link stops working.'}</li>
        <li className="flex gap-2.5"><Dot />The progress goes with it{completed > 0 ? `, including the ${completed} ${unitOf(circle.split_by).word} already read` : ''}, along with the activity and reminders.</li>
      </ul>
      {error && <p role="alert" className="mt-3 rounded-2xl bg-clay-tint px-4 py-3 text-sm text-danger">{error}</p>}
      <div className="mt-5 flex flex-col gap-2 pb-6">
        <Button type="button" onClick={go} disabled={busy} className="bg-danger text-white hover:bg-[#a72d23]">
          {busy ? <><Spinner /> Deleting</> : 'Delete for everyone'}
        </Button>
        <Button ref={safe} type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>Keep the circle</Button>
      </div>
    </Sheet>
  );
}

/* ----------------------------------------------------------------- Leave */

function LeaveSheet({ open, onOpenChange, circle, myOpenJuz, onDone }: {
  open: boolean; onOpenChange: (o: boolean) => void; circle: Circle; myOpenJuz: number[]; onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const safe = useRef<HTMLButtonElement>(null);
  const go = async () => {
    setBusy(true); setError(undefined);
    try { await rpc('leave_circle', { p_circle: circle.id }); onDone(); }
    catch (err) { setError(errorMessage(err)); setBusy(false); }
  };
  const W = unitOf(circle.split_by).Word, w = unitOf(circle.split_by).word;
  const list = myOpenJuz.length === 1 ? `${W} ${myOpenJuz[0]}` : `${W} ${myOpenJuz.slice(0, -1).join(', ')} and ${myOpenJuz[myOpenJuz.length - 1]}`;
  return (
    <Sheet open={open} onOpenChange={(o) => { if (!busy) { setError(undefined); onOpenChange(o); } }} initialFocus={safe} overline="Leave circle" title={`Leave “${circle.name}”?`}
      description="You can come back any time with the circle’s link.">
      <ul className="flex flex-col gap-2 rounded-2xl bg-paper-2 px-4 py-3.5 text-[15px] text-ink-2">
        {myOpenJuz.length > 0 && <li className="flex gap-2.5"><Dot />{list} {myOpenJuz.length === 1 ? 'goes' : 'go'} back to open, so someone else can read {myOpenJuz.length === 1 ? 'it' : 'them'}.</li>}
        <li className="flex gap-2.5"><Dot />Any {w} you’ve finished stay counted in the khatm.</li>
      </ul>
      {error && <p role="alert" className="mt-3 rounded-2xl bg-clay-tint px-4 py-3 text-sm text-danger">{error}</p>}
      <div className="mt-5 flex flex-col gap-2 pb-6">
        <Button type="button" onClick={go} disabled={busy} className="bg-danger text-white hover:bg-[#a72d23]">
          {busy ? <><Spinner /> Leaving</> : 'Leave circle'}
        </Button>
        <Button ref={safe} type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>Stay</Button>
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------- Hand over */

function HandOverSheet({ open, onOpenChange, circle, others, myOpenJuz, onDelete, onDone }: {
  open: boolean; onOpenChange: (o: boolean) => void; circle: Circle; others: Member[]; myOpenJuz: number[];
  onDelete: () => void; onDone: () => void;
}) {
  const [heir, setHeir] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const safe = useRef<HTMLButtonElement>(null);
  const chosen = others.find((m) => m.id === heir);
  const go = async () => {
    if (!chosen) return;
    setBusy(true); setError(undefined);
    try { await rpc('hand_over_circle', { p_circle: circle.id, p_member: chosen.id, p_leave: true }); onDone(); }
    catch (err) { setError(errorMessage(err)); setBusy(false); }
  };
  const first = (m: Member) => shortName(m.display_name);
  const W = unitOf(circle.split_by).Word, w = unitOf(circle.split_by).word;
  const list = myOpenJuz.length === 1 ? `${W} ${myOpenJuz[0]}` : `${W} ${myOpenJuz.slice(0, -1).join(', ')} and ${myOpenJuz[myOpenJuz.length - 1]}`;

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!busy) { setError(undefined); setHeir(null); onOpenChange(o); } }} initialFocus={safe}
      overline="Hand over and leave" title="Who should look after the circle?" className="max-h-[calc(100dvh-8px)] overflow-y-auto"
      description={others.length ? 'They’ll be able to edit it, invite people and send reminders. Then you’ll leave.' : undefined}>
      {others.length === 0 ? (
        <div className="pb-6">
          <p className="text-[15px] leading-relaxed text-ink-2">No one else has joined yet. Once someone joins, you can hand the circle to them. If you don’t need it any more, you can delete it.</p>
          <div className="mt-5 flex flex-col gap-2">
            <Button ref={safe} type="button" variant="secondary" onClick={() => onOpenChange(false)}>Close</Button>
            <Button type="button" variant="danger" onClick={onDelete}>Delete circle instead</Button>
          </div>
        </div>
      ) : (
        <div className="pb-6">
          <fieldset className="min-w-0">
            <legend className="sr-only">Choose the new organiser</legend>
            <div className="flex max-h-[40dvh] flex-col gap-2 overflow-y-auto p-0.5">
              {others.map((m) => {
                const on = heir === m.id;
                return (
                  <label key={m.id}
                    className={cn('flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl px-3.5 py-2 transition-shadow duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink',
                      on ? 'bg-paper-2 shadow-[0_0_0_2px_var(--color-ink)]' : 'bg-card shadow-[0_0_0_1px_var(--color-line-2)] hover:shadow-[0_0_0_1px_var(--color-ink-3)]')}>
                    <input type="radio" name="heir" value={m.id} checked={on} onChange={() => setHeir(m.id)} className="sr-only" />
                    <Avatar name={m.display_name} colors={personHue(m.id)} size={34} ring={false} />
                    <span className="min-w-0 flex-1 text-[16px] font-medium text-ink break-words line-clamp-3"><bdi>{m.display_name}</bdi></span>
                    <span aria-hidden className={cn('grid size-5 place-items-center rounded-full', on ? 'bg-ink' : 'shadow-[0_0_0_1.5px_var(--color-ink-3)]')}>
                      {on && <svg viewBox="0 0 12 12" className="size-3 text-white"><path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <ul className="mt-4 flex flex-col gap-2 rounded-2xl bg-paper-2 px-4 py-3.5 text-[15px] text-ink-2">
            {myOpenJuz.length > 0 && <li className="flex gap-2.5"><Dot />{list} {myOpenJuz.length === 1 ? 'goes' : 'go'} back to open, so someone else can read {myOpenJuz.length === 1 ? 'it' : 'them'}.</li>}
            <li className="flex gap-2.5"><Dot />Any {w} you’ve finished stay counted. You can come back with the circle’s link.</li>
          </ul>
          {error && <p role="alert" className="mt-3 rounded-2xl bg-clay-tint px-4 py-3 text-sm text-danger">{error}</p>}
          <div className="mt-5 flex flex-col gap-2">
            <Button type="button" onClick={go} disabled={busy || !chosen}>
              {busy ? <><Spinner /> Handing over</> : chosen ? `Hand over to ${first(chosen)} and leave` : 'Choose someone first'}
            </Button>
            <Button ref={safe} type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

const Dot = () => <span aria-hidden className="mt-[9px] size-1.5 shrink-0 rounded-full bg-ink-3" />;

const PencilIcon = () => <svg viewBox="0 0 20 20" className="size-5"><path d="M12.8 3.7a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L7.6 15.9 3.5 16.5l.6-4.1 8.7-8.7Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
const TrashIcon = () => <svg viewBox="0 0 20 20" className="size-5"><path d="M4 6h12M8 6V4.5h4V6M5.5 6l.7 9.6a1.5 1.5 0 0 0 1.5 1.4h4.6a1.5 1.5 0 0 0 1.5-1.4L14.5 6M8.5 9v5M11.5 9v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const LeaveIcon = () => <svg viewBox="0 0 20 20" className="size-5"><path d="M8 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8M12.5 6.5 16 10l-3.5 3.5M16 10H8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
