'use client';
import { useState } from 'react';
import { track } from '@/lib/analytics';
import { copyText } from '@/lib/copy';
import { TextMorph } from 'torph/react';
import { showJoinCode } from '@/lib/khatm/client';
import { Sheet } from './sheet';

export function inviteUrl(code: string) {
  return `${typeof window === 'undefined' ? '' : window.location.origin}/join/${code}`;
}

/** Selects the link as it appears, ready for a manual copy. */
function selectAll(el: HTMLElement | null) {
  if (el) window.getSelection()?.selectAllChildren(el);
}

/** Share the circle: the link, then WhatsApp first because that’s where these links travel. */
export function InviteSheet({
  open, onOpenChange, code, joinCode, circleName, fresh, invited = [], word = 'juz',
}: { word?: string; open: boolean; onOpenChange: (o: boolean) => void; code: string; joinCode?: string; circleName: string; fresh?: boolean; invited?: string[] }) {
  const [copied, setCopied] = useState(false);
  // The browser refused to copy, so the link is laid out in full to copy by hand.
  const [blocked, setBlocked] = useState(false);
  const url = inviteUrl(code);
  const orCode = joinCode ? `\nOr enter the circle code ${showJoinCode(joinCode)} at ${typeof window === 'undefined' ? '' : window.location.host}` : '';
  const message = (invited.length
    ? `Join our khatm “${circleName}”. Open the link and tap your name to get your ${word}: ${url}`
    : `Join our khatm circle “${circleName}” and pick a ${word} to read: ${url}`) + orCode;

  const put = async (text: string) => {
    const ok = await copyText(text);
    setCopied(ok);
    setBlocked(!ok);
    if (ok) setTimeout(() => setCopied(false), 1800);
  };
  const copy = () => {
    track('invite_shared', { method: 'copy' });
    return put(url);
  };

  const more = async () => {
    track('invite_shared', { method: 'share' });
    if (!navigator.share) return put(message);
    try {
      await navigator.share({ title: circleName, text: message });
    } catch (e) {
      // Closing the share menu is a choice; anything else means it never opened.
      if (!(e instanceof DOMException && e.name === 'AbortError')) await put(message);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={fresh ? 'Your circle is ready' : 'Invite your circle'}
      description={invited.length
        ? `Post this one link in your group chat. Everyone opens it and taps their name to get their ${word}.`
        : fresh ? 'Send this link to family and friends. Anyone who opens it can join with just their name.' : 'Anyone with this link can join with just their name.'}
    >
      {invited.length > 0 && (
        <p className="mb-3 text-[13px] leading-snug text-ink-3">Waiting for <span className="text-ink-2">{invited.slice(0, 4).join(', ')}{invited.length > 4 ? ` and ${invited.length - 4} more` : ''}</span></p>
      )}
      {blocked ? (
        <div className="rounded-2xl bg-paper-2 px-4 py-3">
          <p ref={selectAll} className="font-mono text-[13px] leading-relaxed break-all text-ink select-all">{url}</p>
        </div>
      ) : (
        <button type="button" onClick={copy} className="flex w-full items-center gap-3 rounded-2xl bg-paper-2 py-3 pr-3 pl-4 text-left transition-colors duration-150 hover:bg-sand/70" aria-label="Copy invite link">
          <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink-2" title={url}>{url.replace(/^https?:\/\//, '')}</span>
          <span className="shrink-0 text-[13px] font-medium text-clay" aria-live="polite"><TextMorph>{copied ? 'Copied' : 'Copy'}</TextMorph></span>
        </button>
      )}
      <p role="status" className={blocked ? 'mt-2 px-1 text-[13px] leading-snug text-ink-2' : 'sr-only'}>
        {blocked ? 'Your browser blocked copying. The link above is selected, so copy it from there.' : ''}
      </p>
      {joinCode && <CodeRow code={joinCode} />}
      <div className="mt-5 grid grid-cols-3 gap-2 pb-3">
        <ShareTarget label="WhatsApp" onClick={() => track('invite_shared', { method: 'whatsapp' })} href={`https://wa.me/?text=${encodeURIComponent(message)}`}>
          <svg viewBox="0 0 24 24" aria-hidden className="size-6 fill-current"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.6-.3z" /></svg>
        </ShareTarget>
        <ShareTarget label={copied ? 'Copied' : 'Copy link'} onClick={copy}>
          <svg viewBox="0 0 24 24" aria-hidden className="size-6"><rect x="8" y="8" width="12" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>
        </ShareTarget>
        <ShareTarget label="More" onClick={more}>
          <svg viewBox="0 0 24 24" aria-hidden className="size-6"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v6h14v-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </ShareTarget>
      </div>
    </Sheet>
  );
}

/** The short code, for saying out loud or typing in. Big enough to read across a table. */
function CodeRow({ code }: { code: string }) {
  const { state, copy } = useCopyCode(code);
  return (
    <button type="button" onClick={copy} aria-label={`Copy circle code ${showJoinCode(code)}`}
      className="mt-2 flex w-full items-center gap-3 rounded-2xl bg-paper-2 py-3 pr-3 pl-4 text-left transition-colors duration-150 hover:bg-sand/70">
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-ink-3">Or share the circle code</span>
        <span className="mt-0.5 block font-mono text-[20px] font-semibold tracking-[0.08em] text-ink">{showJoinCode(code)}</span>
      </span>
      <span className="shrink-0 text-[13px] font-medium text-clay" aria-live="polite"><TextMorph>{state === 'copied' ? 'Copied' : state === 'blocked' ? 'Couldn’t copy' : 'Copy'}</TextMorph></span>
    </button>
  );
}

/** Copies a circle code and reports how it went for a moment. */
export function useCopyCode(code: string) {
  const [state, setState] = useState<'copied' | 'blocked' | null>(null);
  const copy = async () => {
    track('invite_shared', { method: 'code' });
    setState((await copyText(showJoinCode(code))) ? 'copied' : 'blocked');
    setTimeout(() => setState(null), 1800);
  };
  return { state, copy };
}

function ShareTarget({ label, href, onClick, children }: { label: string; href?: string; onClick?: () => void; children: React.ReactNode }) {
  const inner = (
    <>
      <span className="grid size-14 place-items-center rounded-full bg-clay-tint text-clay-deep transition-[transform,background-color] duration-150 group-hover:bg-clay group-hover:text-clay-on group-active:scale-[0.94]">{children}</span>
      <span className="text-[13px] text-ink-2">{label}</span>
    </>
  );
  const cls = 'group flex flex-col items-center gap-2 rounded-2xl py-1 outline-offset-4';
  return href
    ? <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={cls}>{inner}</a>
    : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}
