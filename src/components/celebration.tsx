'use client';
import { copyText } from '@/lib/copy';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { JUZ, personHue, TILE } from '@/lib/juz';
import type { Member } from '@/lib/khatm/client';
import { BandArt } from './band-art';
import { Confetti } from './confetti';
import { Avatar, Button, Chip, Medal, buttonClass } from './ui';
import { CheckIcon } from './juz-grid';
import { Sheet } from './sheet';
import { drawKhatmCard } from '@/lib/khatm-card';
import { shortName } from '@/lib/format';

type Dua = { key: string; arabic: string; translation: string; transliteration: string };

/** The khatm dua shown on completion. Qur’an text comes from the Quran Foundation API. */
// TODO(scholar review): confirm the dua selection before launch (prd.md §18.5).
const DUA_KEY = '3:8';

function useDua() {
  const [dua, setDua] = useState<Dua | null>();
  useEffect(() => {
    fetch(`/api/quran/verse/${DUA_KEY}`).then((r) => (r.ok ? r.json() : null)).then(setDua).catch(() => setDua(null));
  }, []);
  return dua;
}

function readBy(members: Member[]) {
  const names = members.map((m) => shortName(m.display_name));
  if (names.length <= 2) return `Read by ${names.join(' and ')}`;
  return `Read by ${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

export function Celebration({
  circleName, members, completedAt, code, onClose,
}: { circleName: string; members: Member[]; completedAt: string | null; code: string; onClose?: () => void }) {
  const reduce = useReducedMotion();
  const dua = useDua();
  const [burst, setBurst] = useState(0);
  const [shared, setShared] = useState<'copied' | 'blocked' | null>(null);
  const [openedAt] = useState(() => Date.now());
  const date = new Date(completedAt ?? openedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

  // Where each tile starts before it flies into the mosaic.
  const scatter = useMemo(
    () => JUZ.map((n) => ({ x: ((n * 73) % 200) - 100, y: ((n * 131) % 260) - 180, r: ((n * 47) % 70) - 35 })),
    [],
  );

  // The celebration replaces the dashboard in place, so start it from the top.
  useEffect(() => { window.scrollTo(0, 0); }, []);

  useEffect(() => {
    const t = setTimeout(() => setBurst(1), reduce ? 0 : 1250);
    return () => clearTimeout(t);
  }, [reduce]);

  // The share card: drawn once when asked for, then previewed in a sheet.
  const [card, setCard] = useState<{ blob: Blob; url: string } | null>(null);
  const [cardOpen, setCardOpen] = useState(false);
  const [cardError, setCardError] = useState(false);
  const text = `Alhamdulillah, we completed the Qur’an together in “${circleName}”. Thirty juz, many hearts, one shared khatm.`;
  const file = card && new File([card.blob], 'our-khatm.png', { type: 'image/png' });
  const canShareFile = !!file && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [file] });

  const openCard = async () => {
    setCardOpen(true);
    if (card) return;
    try {
      const blob = await drawKhatmCard({ circleName, readers: members.filter((m) => m.status === 'active').map((m) => m.display_name), date });
      setCard({ blob, url: URL.createObjectURL(blob) });
    } catch { setCardError(true); }
  };
  useEffect(() => () => { if (card) URL.revokeObjectURL(card.url); }, [card]);

  const shareImage = async () => {
    if (!file) return;
    try { await navigator.share({ files: [file], text }); } catch { /* Share sheet dismissed. */ }
  };
  const copyMessage = async () => {
    const ok = await copyText(text);
    setShared(ok ? 'copied' : 'blocked');
    setTimeout(() => setShared(null), ok ? 2500 : 5000);
  };

  return (
    <div className="relative min-h-dvh overflow-x-hidden text-ink">
      <Confetti fire={burst} count={110} behind />
      {/* Same dark band as every other screen; the certificate hangs from it. */}
      <div aria-hidden className="hero-band absolute inset-x-0 top-0 isolate h-[300px] overflow-hidden"><BandArt kind="kaaba" className="opacity-[0.1]" /></div>

      <div className="relative z-10 mx-auto flex max-w-[520px] flex-col items-center px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-center">
        <Chip className="mt-6" lead={<span className="grid size-5 place-items-center rounded-full bg-white text-ink"><CheckIcon className="size-3" /></span>}>Khatm complete</Chip>
        <p className="mt-3 font-display text-[26px] leading-tight font-semibold tracking-[-0.03em] text-white">{circleName}</p>

        {/* The certificate: one card that holds the whole story, made to be shared. */}
        <section aria-label="Your khatm" className="relative mt-24 w-full rounded-[28px] bg-card px-6 pt-16 pb-6 shadow-[var(--shadow-pop)]">
          <div className="relative mx-auto w-full max-w-[280px]">
            <div className="grid grid-cols-6 gap-1.5" role="img" aria-label="All 30 juz completed">
              {JUZ.map((n, i) => (
                <motion.span
                  key={n}
                  initial={reduce ? false : { opacity: 0, x: scatter[i].x, y: scatter[i].y, rotate: scatter[i].r, scale: 0.6 }}
                  animate={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 170, damping: 19, delay: reduce ? 0 : 0.15 + i * 0.022 }}
                  className="grid aspect-square place-items-center rounded-[10px]"
                  style={{ background: TILE.solid, color: TILE.on }}
                >
                  <span className="font-display text-[12px] font-semibold tabular">{n}</span>
                </motion.span>
              ))}
            </div>
            <motion.div
              className="absolute -top-[124px] left-1/2 -ml-[52px]"
              initial={reduce ? false : { scale: 0, rotate: -40 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 16, delay: reduce ? 0 : 1.15 }}
            >
              <Medal label="30" caption="khatm" size={104} gold />
            </motion.div>
          </div>

          <motion.div
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1], delay: reduce ? 0 : 1.35 }}
          >
            <h1 className="mt-7 font-display text-[44px] leading-none font-semibold tracking-[-0.025em]">Alhamdulillah</h1>
            <p className="mx-auto mt-3 max-w-[24rem] text-[16px] leading-relaxed text-ink-2">
              <span className="font-medium text-ink">{circleName}</span> completed the Qur’an together. Thirty juz, many hearts, one shared khatm.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5 border-t border-line pt-4">
              <div className="flex items-center">
                {members.slice(0, 5).map((m) => <Avatar key={m.id} name={m.display_name} colors={personHue(m.id)} size={26} className="-ml-2 ring-card first:ml-0" />)}
              </div>
              <p className="text-left text-[13px] leading-snug text-ink-3">{readBy(members)}<br />{date}</p>
            </div>
          </motion.div>
        </section>

        <div className="mt-5 flex w-full flex-col gap-2">
          <Button size="lg" onClick={openCard}>Share the good news</Button>
          {onClose
            ? <Button size="lg" variant="ghost" onClick={onClose}>Back to the circle</Button>
            : <Link href={`/circle/${code}`} className={buttonClass('ghost', 'lg')}>Back to the circle</Link>}
        </div>

        <motion.section
          aria-labelledby="dua-title"
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduce ? 0 : 1.8, duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
          className="mt-8 w-full rounded-[28px] bg-card p-6 text-left text-ink shadow-[var(--shadow-card)]"
        >
          <div className="flex items-center justify-between">
            <h2 id="dua-title" className="font-display text-xl font-semibold">A dua to close your khatm</h2>
            <span className="grid size-7 place-items-center rounded-full bg-ink text-on-ink"><CheckIcon className="size-3.5" /></span>
          </div>
          {dua === undefined && <div className="mt-5 h-28 animate-pulse rounded-2xl bg-paper-2" aria-label="Loading dua" />}
          {dua === null && <p className="mt-4 text-[15px] text-ink-2">The dua couldn’t load right now. Check your connection and reopen this page.</p>}
          {dua && (
            <>
              <p lang="ar" className="quran mt-5 text-right text-[27px] text-ink">{dua.arabic}</p>
              {dua.transliteration && <p className="mt-3 text-[15px] leading-relaxed text-ink-2 italic">{dua.transliteration}</p>}
              <p className="mt-3 text-[16px] leading-relaxed text-ink">{dua.translation}</p>
              <p className="mt-4 text-[13px] text-ink-3">Qur’an {dua.key} · Sahih International · Text from the Quran Foundation</p>
            </>
          )}
        </motion.section>

        <Sheet open={cardOpen} onOpenChange={setCardOpen} overline="Share" title="Your khatm card" description="Send it to your family group or post it to your status.">
          <div className="mx-auto aspect-[4/5] w-full max-w-[300px] overflow-hidden rounded-[20px] bg-[#141414] shadow-[var(--shadow-pop)]">
            {card
              ? /* eslint-disable-next-line @next/next/no-img-element -- a local blob preview, not a page asset */
                <img src={card.url} alt={`Khatm card: Alhamdulillah, ${circleName} completed the Qur’an together, ${date}`} className="size-full object-cover" />
              : cardError
                ? <p className="grid size-full place-items-center p-6 text-center text-[14px] text-white/70">The card couldn’t be made in this browser. You can still copy the message below.</p>
                : <div className="size-full animate-pulse bg-white/5" aria-label="Making your card" />}
          </div>
          <div className="mt-5 flex flex-col gap-2">
            {canShareFile && <Button size="lg" onClick={shareImage}>Share image</Button>}
            {card && (
              <a href={card.url} download="our-khatm.png" className={buttonClass(canShareFile ? 'secondary' : 'primary', 'lg')}>Save image</a>
            )}
            <Button size="lg" variant="ghost" onClick={copyMessage}>{shared === 'copied' ? 'Message copied' : shared === 'blocked' ? 'Your browser blocked copying' : 'Copy the message'}</Button>
          </div>
        </Sheet>

        <div className="mt-8">
          <Link href="/create" className="mt-1 text-sm font-medium text-ink-3 underline-offset-4 hover:text-ink hover:underline">Start another khatm</Link>
        </div>
      </div>
    </div>
  );
}
