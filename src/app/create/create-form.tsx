'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Field, Spinner, cn, inputClass } from '@/components/ui';
import { ensureSession, errorMessage, rpc } from '@/lib/khatm/client';
import { targetOptions } from '@/lib/season';
import { Calendar } from '@/components/calendar';


/** Starting points for a name, tapped in like Cal AI's group-name chips. */
const DEADLINES = [
  { hours: 24, label: '24 hours' },
  { hours: 48, label: '48 hours' },
  { hours: 72, label: '3 days' },
  { hours: null, label: 'Keep waiting' },
] as const;

/** Mirrors create_circle: contiguous blocks, the first (30 mod n) readers get one extra. */
export function splitJuz(n: number) {
  const base = Math.floor(30 / n), extra = 30 % n;
  let next = 1;
  return Array.from({ length: n }, (_, i) => {
    const take = base + (i < extra ? 1 : 0);
    const range = take === 0 ? null : take === 1 ? `Juz ${next}` : `Juz ${next}–${next + take - 1}`;
    next += take;
    return { take, range };
  });
}

const NAME_IDEAS = ['Family khatm', 'For our grandmother', 'Friends of the masjid', 'Ramadan khatm'];

const schema = z
  .object({
    name: z.string().trim().min(1, 'Give your circle a name.').max(80, 'Keep it under 80 characters.'),
    organiser: z.string().trim().min(1, 'Add your name so others know who started it.').max(40, 'Keep it under 40 characters.'),
    target: z.string(),
    date: z.string().optional(),
    description: z.string().trim().max(500, 'Keep it under 500 characters.').optional(),
  })
  .refine((v) => v.target !== 'custom' || !!v.date, { path: ['date'], message: 'Choose the date you’re aiming for.' });

type Values = z.infer<typeof schema>;

export function CreateForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string>();
  // Ramadan targets in Ramadan (and Sha'ban); a week, a month or "before Ramadan" the rest of the year.
  const [{ options: targets, fallback }] = useState(() => targetOptions());
  const { register, handleSubmit, control, setValue, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { target: fallback, name: '', organiser: '', description: '' },
  });
  const target = useWatch({ control, name: 'target' });
  const organiser = useWatch({ control, name: 'organiser' });
  const date = useWatch({ control, name: 'date' });
  const [todayIso] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const [people, setPeople] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [includeMe, setIncludeMe] = useState(true);
  const [joinHours, setJoinHours] = useState<number | null>(48);
  const addPerson = () => {
    const n = draft.trim().slice(0, 40);
    if (!n || people.length >= 29) return;
    setPeople((p) => [...p, n]);
    setDraft('');
  };
  const readers = [...(includeMe ? [organiser?.trim() ? `${organiser.trim()} (you)` : 'You'] : []), ...people];
  const split = readers.length ? splitJuz(readers.length) : [];
  // Two people with the same name can't tell which place on the join page is theirs.
  const key = (n: string) => n.trim().toLocaleLowerCase();
  const allNames = [...(includeMe && organiser?.trim() ? [organiser.trim()] : []), ...people];
  const twins = [...new Set(allNames.filter((n, i) => allNames.findIndex((m) => key(m) === key(n)) !== i).map((n) => (allNames.find((m) => key(m) === key(n)) ?? n).trim()))];

  const onSubmit = async (v: Values) => {
    setServerError(undefined);
    try {
      await ensureSession();
      const rows = await rpc<{ circle_id: string; invite_code: string }[]>('create_circle', {
        p_name: v.name,
        p_organiser_name: v.organiser,
        p_description: v.description || null,
        p_target_date: v.target === 'custom' ? v.date : (targets.find((t) => t.value === v.target)?.date ?? null),
        p_target_label: targets.find((t) => t.value === v.target)?.label_db ?? null,
        p_people: people,
        p_include_organiser: includeMe,
        p_join_hours: joinHours,
      });
      router.push(`/circle/${rows[0].invite_code}?welcome=new`);
    } catch (err) {
      setServerError(errorMessage(err));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
      <Field id="name" label="Circle name" hint="Something your group will recognise." error={errors.name?.message}>
        <input id="name" autoComplete="off" placeholder="The Rahman family khatm" className={inputClass}
          aria-invalid={!!errors.name} aria-describedby={errors.name ? 'name-error' : 'name-hint'} {...register('name')} />
      </Field>
      <div className="-mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" aria-label="Name ideas">
        {NAME_IDEAS.map((idea) => (
          <button key={idea} type="button" onClick={() => setValue('name', idea, { shouldValidate: true })}
            className="shrink-0 rounded-full bg-paper-2 px-3.5 py-1.5 text-[13px] text-ink-2 transition-colors duration-150 hover:bg-sand hover:text-ink">
            {idea}
          </button>
        ))}
      </div>

      <Field id="organiser" label="Your name" hint="Shown next to the juz you read." error={errors.organiser?.message}>
        <input id="organiser" autoComplete="given-name" placeholder="Aisha" className={inputClass}
          aria-invalid={!!errors.organiser} aria-describedby={errors.organiser ? 'organiser-error' : 'organiser-hint'} {...register('organiser')} />
      </Field>

      <section aria-labelledby="people-title" className="rounded-[24px] bg-card p-4 shadow-[0_0_0_1px_var(--color-line-2)]">
        <h2 id="people-title" className="font-display text-[19px] font-semibold">Who’s reading?</h2>
        <p className="mt-1 text-[14px] leading-snug text-ink-2">Add the people in your group and we’ll split the 30 juz between you. You can also skip this and let everyone pick their own.</p>
        <div className="mt-3 flex gap-2">
          <label htmlFor="person" className="sr-only">Add a person</label>
          <input id="person" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a name" autoComplete="off" maxLength={40}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPerson(); } }}
            className="h-12 min-w-0 flex-1 rounded-2xl bg-paper-2/70 px-4 text-[16px] outline-none placeholder:text-ink-3 focus:shadow-[0_0_0_2px_var(--color-ink)]" />
          <Button type="button" variant="secondary" onClick={addPerson} disabled={!draft.trim() || people.length >= 29}>Add</Button>
        </div>
        {people.length > 0 && (
          <>
            <ul className="mt-4 flex flex-col divide-y divide-line" aria-label="How the juz will be split">
              {readers.map((name, i) => (
                <li key={`${name}-${i}`} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1 text-[15px] break-words line-clamp-3"><bdi>{name}</bdi></span>
                  <span className="shrink-0 text-[13px] font-medium text-clay tabular">{split[i]?.range ?? 'No juz'}</span>
                  {!(includeMe && i === 0) && (
                    <button type="button" aria-label={`Remove ${name}`} onClick={() => setPeople((p) => p.filter((_, j) => j !== i - (includeMe ? 1 : 0)))}
                      className="grid size-7 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-paper-2 hover:text-ink">×</button>
                  )}
                </li>
              ))}
            </ul>
            {twins.length > 0 && (
              <p role="status" className="mt-2 rounded-2xl bg-clay-tint px-4 py-3 text-[14px] leading-snug text-clay-deep">
                You’ve added {twins.length === 1 ? <>two people called <bdi className="font-medium">{twins[0]}</bdi></> : <>the same name more than once ({twins.map((t, i) => <span key={t}>{i > 0 && ', '}<bdi className="font-medium">{t}</bdi></span>)})</>}. Add a surname or initial so each can tell which place is theirs.
              </p>
            )}
            <label className="mt-2 flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-paper-2/70 px-4 py-3">
              <span className="text-[15px]">Include me in the split</span>
              <input type="checkbox" checked={includeMe} onChange={(e) => setIncludeMe(e.target.checked)} className="peer sr-only" />
              <span aria-hidden className="relative h-6 w-10 rounded-full bg-control-off transition-colors peer-checked:bg-olive after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink" />
            </label>
            <fieldset className="mt-4 min-w-0">
              <legend className="px-1 text-[13px] font-medium text-ink-3">If someone hasn’t joined within</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {DEADLINES.map((d) => (
                  <button key={d.label} type="button" aria-pressed={joinHours === d.hours} onClick={() => setJoinHours(d.hours)}
                    className={cn('rounded-full px-3.5 py-2 text-[14px] transition-colors duration-150',
                      joinHours === d.hours ? 'bg-clay-tint font-medium text-clay-deep shadow-[0_0_0_1.5px_var(--color-clay)]' : 'bg-paper-2 text-ink-2 hover:bg-sand')}>
                    {d.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 px-1 text-[13px] leading-snug text-ink-3">
                {joinHours ? 'Their juz are shared out to the people who have joined.' : 'Their juz stay set aside for them until you change it.'}
              </p>
            </fieldset>
          </>
        )}
      </section>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 px-1 text-[13px] font-medium text-ink-3">Aim to finish by</legend>
        <div className="flex flex-col gap-2">
          {targets.map((t) => {
            const on = target === t.value;
            return (
              <label key={t.value}
                className={cn('relative flex h-13 cursor-pointer items-center gap-3 rounded-2xl bg-card px-4 text-[15px] font-medium transition-shadow duration-150 has-[:focus-visible]:outline-[2.5px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink has-[:focus-visible]:outline',
                  on ? 'bg-clay-tint text-clay-deep shadow-[0_0_0_2px_var(--color-clay)]' : 'shadow-[0_0_0_1px_var(--color-line-2)] hover:shadow-[0_0_0_1px_var(--color-ink-3)]')}>
                <input type="radio" value={t.value} className="sr-only" {...register('target')} />
                <span aria-hidden className={cn('grid size-4 place-items-center rounded-full shadow-[0_0_0_1.5px_var(--color-ink-3)]', on && 'shadow-[0_0_0_1.5px_var(--color-clay)]')}>{on && <span className="size-2 rounded-full bg-clay" />}</span>
                <span className="flex-1">{t.label}</span>
                {(t.value === 'custom' ? date : t.date) && <span className="text-[13px] font-normal text-ink-3 tabular">{new Date(`${t.value === 'custom' ? date : t.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>}
              </label>
            );
          })}
        </div>
      </fieldset>

      {target === 'custom' && (
        <div className="-mt-2 flex flex-col gap-1.5">
          <p id="date-label" className="text-[13px] font-medium text-ink-2">Choose your finish date</p>
          <input type="hidden" {...register('date')} />
          <Calendar id="date" value={date} min={todayIso} invalid={!!errors.date}
            onChange={(d) => setValue('date', d, { shouldValidate: true })} />
          {errors.date && <p id="date-error" role="alert" className="text-[13px] text-danger">{errors.date.message}</p>}
        </div>
      )}

      <Field id="description" label="A note for your circle (optional)" hint="Who it’s for, or an intention to share." error={errors.description?.message}>
        <textarea id="description" rows={3} placeholder="For our grandmother, may Allah have mercy on her."
          className={cn(inputClass, 'resize-none leading-relaxed')}
          aria-describedby={errors.description ? 'description-error' : 'description-hint'} {...register('description')} />
      </Field>

      {serverError && <p role="alert" className="rounded-2xl bg-clay-tint px-4 py-3 text-sm text-danger">{serverError}</p>}

      {/* Pinned to the bottom on phones, like a native create flow. */}
      <div className="sticky bottom-0 -mx-5 mt-2 bg-gradient-to-t from-paper from-70% to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:bg-none sm:p-0">
        <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
          {isSubmitting ? <><Spinner /> Creating your circle</> : 'Create circle'}
        </Button>
      </div>
    </form>
  );
}
