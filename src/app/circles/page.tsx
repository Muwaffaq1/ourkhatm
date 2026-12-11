import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BandArt } from '@/components/band-art';
import Link from 'next/link';
import { BandHeader, buttonClass } from '@/components/ui';
import { CirclesList, JoinByLink } from './circles-list';
import { InstallApp } from '@/components/install-app';
import { ThemePicker } from '@/components/theme-picker';

export const metadata: Metadata = { title: 'Your circles' };

export default function CirclesPage() {
  // One centred column at every width, so nothing sits off to one side on a wide screen.
  return (
    <main className="mx-auto min-h-dvh max-w-[560px] px-5 pb-16">
      <BandHeader art={<BandArt kind="umbrellas" />} title="Your circles">
        <Link href="/create" className={buttonClass('primary', 'md', 'mt-3 bg-white text-ink hover:bg-white/90')}>
          <svg viewBox="0 0 16 16" aria-hidden className="size-4"><path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          Start a khatm
        </Link>
      </BandHeader>
      <div className="relative -mt-14"><Suspense fallback={<div className="grid animate-pulse gap-3" aria-busy="true">{[0, 1].map((i) => <div key={i} className="h-40 rounded-[24px] bg-paper-2" />)}</div>}><CirclesList /></Suspense></div>
      <InstallApp className="mt-6" />
      <JoinByLink />
      <ThemePicker className="mt-10 rounded-[22px] bg-card py-3 pr-3 pl-5 shadow-[var(--shadow-card)]" />
    </main>
  );
}
