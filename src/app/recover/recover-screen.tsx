'use client';
import { useState } from 'react';
import Link from 'next/link';
import { TextMorph } from 'torph/react';
import { copyText } from '@/lib/copy';
import { Button, Field, Spinner, buttonClass, inputClass } from '@/components/ui';
import { ensureSession, errorMessage, rpc } from '@/lib/khatm/client';
import { supabaseBrowser } from '@/lib/supabase/client';
import { plural } from '@/lib/format';

export function SaveCode() {
  const [code, setCode] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const create = async () => {
    setBusy(true); setError(undefined);
    try {
      const { data } = await supabaseBrowser().auth.getSession();
      if (!data.session) throw new Error('NO_SESSION');
      setCode(await rpc<string>('create_recovery_code'));
    } catch (err) {
      setError(err instanceof Error && err.message === 'NO_SESSION' ? 'This device isn’t in any circles yet, so there’s nothing to save.' : errorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <section aria-labelledby="save-title" className="rounded-[26px] bg-card p-6 shadow-[var(--shadow-pop)]">
      <h2 id="save-title" className="font-display text-2xl font-semibold">Save a recovery code</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-2">ourkhatm remembers you on this device without an account. A code lets you bring your circles to a new phone or browser.</p>
      {code ? (
        <div className="mt-5">
          <p className="rounded-2xl bg-ink px-4 py-4 text-center font-mono text-[20px] font-semibold tracking-[0.12em] text-paper select-all">{code}</p>
          <p className="mt-3 text-sm text-ink-3">Keep it somewhere safe. We only show it once, and it works for 180 days.</p>
          <Button variant="secondary" className="mt-4 w-full" onClick={async () => { const ok = await copyText(code); setCopied(ok); setBlocked(!ok); }}>
            <TextMorph>{copied ? 'Copied' : 'Copy code'}</TextMorph>
          </Button>
          {blocked && <p role="alert" className="mt-3 text-sm text-danger">Your browser blocked copying. Select the code above and copy it, or write it down.</p>}
        </div>
      ) : (
        <>
          {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
          <Button className="mt-5 w-full" disabled={busy} onClick={create}>{busy ? <><Spinner />Creating code</> : 'Create my code'}</Button>
        </>
      )}
    </section>
  );
}

export function RestoreCode() {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [restored, setRestored] = useState<number>();

  const restore = async (e: React.FormEvent) => {
    e.preventDefault();
    // Typed with or without its dashes, it's the same code.
    const code = (value.toUpperCase().replace(/[^A-Z0-9]/g, '').match(/.{1,4}/g) ?? []).join('-');
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) return setError('Codes look like ABCD-EFGH-JKLM-NPQR.');
    setBusy(true); setError(undefined);
    try {
      await ensureSession();
      setRestored(await rpc<number>('redeem_recovery_code', { p_code: code }));
    } catch (err) {
      setError(errorMessage(err));
    } finally { setBusy(false); }
  };

  if (restored !== undefined) {
    return (
      <section className="rounded-[26px] bg-card p-6 shadow-[var(--shadow-pop)]" role="status">
        <h2 className="font-display text-2xl font-semibold text-olive">Welcome back</h2>
        <p className="mt-2 text-[15px] text-ink">{plural(restored, 'circle')} restored to this device.</p>
        <Link href="/circles" className={buttonClass('primary', 'md', 'mt-5')}>See your circles</Link>
      </section>
    );
  }

  return (
    <section id="restore" aria-labelledby="restore-title" className="scroll-mt-6 rounded-[26px] bg-card p-6 shadow-[var(--shadow-pop)]">
      <h2 id="restore-title" className="font-display text-2xl font-semibold">Restore on this device</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-2">On your other phone, open Your circles and tap “Save a recovery code”. Enter it here and your circles move to this phone, with your name and your parts.</p>
      <form onSubmit={restore} noValidate className="mt-5 flex flex-col gap-4">
        <Field id="code" label="Recovery code" error={error}>
          <input id="code" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false}
            placeholder="ABCD-EFGH-JKLM-NPQR" className={`${inputClass} font-mono tracking-[0.08em]`} aria-invalid={!!error} aria-describedby={error ? 'code-error' : undefined} />
        </Field>
        <Button type="submit" disabled={busy}>{busy ? <><Spinner />Restoring</> : 'Restore my circles'}</Button>
      </form>
    </section>
  );
}
