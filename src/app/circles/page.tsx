import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BandArt } from '@/components/band-art';
import { BandHeader } from '@/components/ui';
import { CirclesList, JoinByLink } from './circles-list';
import { InstallApp } from '@/components/install-app';

export const metadata: Metadata = { title: 'Your circles' };

export default function CirclesPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-[560px] px-5 pb-16 lg:max-w-[1040px]">
      <BandHeader art={<BandArt kind="umbrellas" />} title="Your circles" />
      <div className="relative -mt-14"><Suspense fallback={<div className="grid animate-pulse gap-3 lg:grid-cols-2" aria-busy="true">{[0, 1].map((i) => <div key={i} className="h-40 rounded-[24px] bg-paper-2" />)}</div>}><CirclesList /></Suspense></div>
      <InstallApp className="mt-6 lg:max-w-[512px]" />
      <JoinByLink />
    </main>
  );
}
