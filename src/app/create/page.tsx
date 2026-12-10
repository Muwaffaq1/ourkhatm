import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BandArt } from '@/components/band-art';
import { BandHeader } from '@/components/ui';
import { CreateForm } from './create-form';

export const metadata: Metadata = { title: 'Start a khatm' };

export default function CreatePage() {
  return (
    <main className="mx-auto min-h-dvh max-w-[520px] px-5 pb-6">
      <BandHeader art={<BandArt kind="dome" />} title="Start a khatm">You’ll get one link to share. Everyone who opens it gets their part to read.</BandHeader>
      <div className="relative -mt-14 rounded-[26px] bg-card p-5 shadow-[var(--shadow-pop)]">
        {/* The deadline choices depend on today's date, so the form renders per visit. */}
        <Suspense fallback={<div className="h-[520px] animate-pulse rounded-2xl bg-paper-2" aria-busy="true" />}><CreateForm /></Suspense>
      </div>
    </main>
  );
}
