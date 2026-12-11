import Link from 'next/link';
import { ThemePicker } from '@/components/theme-picker';
import { HeroMosaic } from '@/components/hero-mosaic';
import { BandArt } from '@/components/band-art';
import { ContinueChip, YourCirclesButton } from '@/components/home-circles';
import { Avatar, Medal, StarNumber, Wordmark, buttonClass } from '@/components/ui';
import { personHue } from '@/lib/juz';

const STEPS = [
  { title: 'Start a circle', body: 'Give it a name and a day to finish by, like Eid or a date that matters to you. You get one link to share.', art: <StartArt /> },
  { title: 'Everyone gets their juz', body: 'Add your people and the 30 juz are split between you, or let each person pick. They open the link and tap their name.', art: <SplitArt /> },
  { title: 'Finish together', body: 'Read in the app, in the Madinah mushaf script. Each juz read fills a tile, and the last one closes the khatm with a dua.', art: <FinishArt /> },
];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      {/* Dark band (as on the circle page); the live demo card sits over its lower edge. */}
      <div className="hero-band relative isolate overflow-hidden text-white">
        <BandArt kind="minarets" />
        <div className="relative mx-auto max-w-[1080px] px-5 sm:px-8">
          <header className="safe-t flex h-16 items-center justify-between">
            <Wordmark className="text-white" />
            <YourCirclesButton />
          </header>
          <section className="pt-10 pb-52 text-center sm:pt-16 sm:pb-60">
            <ContinueChip>For Ramadan, and every month after</ContinueChip>
            <h1 className="mx-auto mt-4 max-w-[13ch] font-display text-[44px] leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-[68px]">
              Complete the Qur’an, together.
            </h1>
            <p className="mx-auto mt-5 max-w-[30rem] text-[17px] leading-relaxed text-white/70">
              Share one link with your family or friends. Everyone takes a juz, and you finish the whole Qur’an between you.
            </p>
            <div className="mx-auto mt-8 flex max-w-[400px] flex-col justify-center gap-2.5 sm:max-w-none sm:flex-row">
              <Link href="/create" className={buttonClass('primary', 'lg', 'bg-white text-ink hover:bg-white/90')}>Start a khatm</Link>
              <Link href="/circles#join" className={buttonClass('secondary', 'lg', 'bg-[#2a2a2a] text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)] hover:bg-[#333]')}>Join a circle</Link>
            </div>
            <p className="mt-4 text-sm text-white/50">Free, with no sign-up. Works in any phone browser.</p>
          </section>
        </div>
      </div>

      <main className="mx-auto w-full max-w-[1080px] flex-1 px-5 sm:px-8">
        <div className="relative mx-auto -mt-32 max-w-[440px] rounded-[26px] bg-card p-4 pt-12 shadow-[var(--shadow-pop)] sm:-mt-36 sm:p-5 sm:pt-14">
          <Medal label="30" caption="juz" size={76} className="absolute -top-10 left-1/2 -translate-x-1/2" />
          <HeroMosaic />
        </div>

        <section aria-labelledby="how" className="mt-20 md:mt-28">
          <h2 id="how" className="text-center font-display text-[30px] leading-tight font-semibold tracking-[-0.03em] sm:text-[38px]">One link, thirty juz</h2>
          <p className="mx-auto mt-2 max-w-[28rem] text-center text-[16px] text-ink-2">From a name to a completed khatm in three steps.</p>
          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex flex-col overflow-hidden rounded-[26px] bg-card shadow-[var(--shadow-card)]">
                {/* A small picture of the step, on a tinted stage, so each card shows rather than tells. */}
                <div aria-hidden className="relative grid h-[168px] place-items-center bg-paper-2/70 px-5">{s.art}</div>
                <div className="p-5 pt-4">
                  <div className="flex items-center gap-2.5">
                    <StarNumber n={i + 1} size={30} fill="var(--color-ink)" color="var(--color-on-ink)" />
                    <h3 className="font-display text-[19px] font-semibold tracking-[-0.02em]">{s.title}</h3>
                  </div>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-ink-2">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* The close: the same dark band the app opens with, a gold medal for the finished khatm. */}
        <section className="hero-band relative isolate mt-20 mb-16 overflow-hidden rounded-[30px] px-6 pt-16 pb-10 text-center text-white md:mt-28">
          <BandArt kind="kaaba" className="opacity-[0.1]" />
          <Medal label="30" caption="khatm" size={88} gold className="mx-auto" />
          <h2 className="mx-auto mt-6 max-w-[18ch] font-display text-[32px] leading-[1.08] font-semibold tracking-[-0.03em] text-balance sm:text-[44px]">
            Thirty juz. Many hearts. One shared khatm.
          </h2>
          <p className="mx-auto mt-3 max-w-[26rem] text-[16px] text-white/65">Start a circle tonight and send the link to your family group.</p>
          <div className="mx-auto mt-7 flex max-w-[400px] flex-col gap-2.5 sm:max-w-none sm:flex-row sm:justify-center">
            <Link href="/create" className={buttonClass('primary', 'lg', 'bg-white text-ink hover:bg-white/90')}>Start a khatm</Link>
            <Link href="/circles#join" className={buttonClass('secondary', 'lg', 'bg-[#2a2a2a] text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)] hover:bg-[#333]')}>Join a circle</Link>
          </div>
        </section>
      </main>

      <footer className="safe-b mx-auto flex w-full max-w-[1080px] flex-col gap-2 px-5 py-6 text-[13px] text-ink-3 sm:flex-row sm:justify-between sm:px-8">
        <span>Qur’an text from the Quran Foundation.</span>
        <Link href="/recover" className="hover:text-ink">Restore your circles on a new device</Link>
        <ThemePicker label={false} className="sm:order-last" />
      </footer>
    </div>
  );
}

/* Step pictures: small, quiet versions of the real screens. */

function StartArt() {
  return (
    <div className="w-full max-w-[250px] rounded-[18px] bg-card p-3.5 shadow-[var(--shadow-pop)]">
      <p className="text-[11px] font-medium text-ink-3">Circle name</p>
      <p className="mt-0.5 font-display text-[16px] font-semibold tracking-[-0.02em]">The Rahman family</p>
      <p className="mt-0.5 text-[12px] text-ink-3">By Eid</p>
      <div className="mt-3 flex items-center gap-2 rounded-full bg-paper-2 py-1.5 pr-1.5 pl-3">
        <span className="min-w-0 flex-1 truncate text-[12px] text-ink-2">ourkhatm · join/rahman</span>
        <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold text-on-ink">Share</span>
      </div>
    </div>
  );
}

function SplitArt() {
  const people = [['Aisha', '1–10'], ['Yusuf', '11–20'], ['Maryam', '21–30']];
  return (
    <ul className="flex w-full max-w-[250px] flex-col gap-1.5">
      {people.map(([name, range], i) => (
        <li key={name} className="flex items-center gap-2.5 rounded-[14px] bg-card px-2.5 py-2 shadow-[var(--shadow-card)]" style={{ transform: `translateX(${(i - 1) * 6}px)` }}>
          <Avatar name={name} colors={personHue(name)} size={26} ring={false} />
          <span className="flex-1 text-[13px] font-medium">{name}</span>
          <span className="rounded-md bg-paper-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink-2 tabular">Juz {range}</span>
        </li>
      ))}
    </ul>
  );
}

function FinishArt() {
  return (
    <div className="relative">
      <div className="grid grid-cols-6 gap-1.5">
        {Array.from({ length: 18 }, (_, i) => (
          <span key={i} className={i < 16 ? 'size-7 rounded-[8px] bg-ink' : 'size-7 rounded-[8px] bg-card shadow-[inset_0_0_0_1px_var(--color-line-2)]'} />
        ))}
      </div>
      <Medal label="30" size={54} gold className="absolute -right-5 -bottom-4" />
    </div>
  );
}
