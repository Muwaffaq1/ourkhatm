'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Sheet } from './sheet';
import { Button, cn } from './ui';

/**
 * "Add ourkhatm to your home screen". Android and desktop Chrome hand us an install prompt;
 * iPhone Safari has none, so there we show the two taps it takes. Hidden once installed,
 * or once dismissed.
 */

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const KEY = 'ourkhatm:install-dismissed';
const noop = () => () => {};

function useEnvironment() {
  return useSyncExternalStore(noop, () => {
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Mac') && navigator.maxTouchPoints > 1);
    const dismissed = localStorage.getItem(KEY) === '1';
    return `${standalone ? 1 : 0}${ios ? 1 : 0}${dismissed ? 1 : 0}`;
  }, () => '100');
}

export function InstallApp({ className }: { className?: string }) {
  const env = useEnvironment();
  const [standalone, ios, dismissedAtLoad] = env.split('').map((c) => c === '1');
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [hidden, setHidden] = useState(false);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallEvent); };
    const onInstalled = () => setHidden(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  if (standalone || dismissedAtLoad || hidden || (!prompt && !ios)) return null;

  const install = async () => {
    if (prompt) {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') setHidden(true);
      setPrompt(null);
    } else setSteps(true);
  };
  const dismiss = () => { localStorage.setItem(KEY, '1'); setHidden(true); };

  return (
    <>
      <div className={cn('flex items-center gap-3.5 rounded-[22px] bg-card p-3.5 pr-3 shadow-[var(--shadow-card)]', className)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a tiny static icon */}
        <img src="/icons/icon-192.png" alt="" className="size-12 shrink-0 rounded-[13px]" />
        <div className="min-w-0 flex-1">
          <p className="font-medium leading-snug">Keep ourkhatm on your phone</p>
          <p className="mt-0.5 text-[13px] leading-snug text-ink-3">Opens like an app, straight to your circles.</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-0.5">
          <Button size="sm" onClick={install}>{prompt ? 'Install' : 'Add'}</Button>
          <button type="button" onClick={dismiss} className="px-2 py-1 text-[12px] text-ink-3 hover:text-ink">Not now</button>
        </div>
      </div>

      <Sheet open={steps} onOpenChange={setSteps} overline="Add to Home Screen" title="Two taps in Safari" description="ourkhatm will sit on your home screen and open full screen, like an app.">
        <ol className="flex flex-col gap-2">
          <Step n={1} icon={<ShareGlyph />}>Tap <b className="font-semibold">Share</b> in Safari’s toolbar</Step>
          <Step n={2} icon={<PlusGlyph />}>Choose <b className="font-semibold">Add to Home Screen</b>, then <b className="font-semibold">Add</b></Step>
        </ol>
        <p className="mt-4 text-[13px] text-ink-3">Using Chrome on iPhone? Tap Share at the top, then Add to Home Screen.</p>
        <Button size="lg" variant="secondary" className="mt-5 w-full" onClick={() => setSteps(false)}>Done</Button>
      </Sheet>
    </>
  );
}

function Step({ n, icon, children }: { n: number; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-[18px] bg-paper-2/70 px-3.5 py-3 text-[15px]">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[12px] font-semibold text-card tabular">{n}</span>
      <span className="flex-1">{children}</span>
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-card text-[#0a84ff] shadow-[var(--shadow-card)]">{icon}</span>
    </li>
  );
}

function ShareGlyph() {
  return <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M10 2.5v10M6.5 6 10 2.5 13.5 6M6 9H4.5v8.5h11V9H14" /></svg>;
}
function PlusGlyph() {
  return <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="3" y="3" width="14" height="14" rx="3.5" /><path d="M10 7v6M7 10h6" /></svg>;
}
