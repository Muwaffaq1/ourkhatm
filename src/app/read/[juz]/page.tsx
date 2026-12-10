import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Spinner } from '@/components/ui';
import { Reader } from './reader';

export async function generateMetadata({ params }: PageProps<'/read/[juz]'>): Promise<Metadata> {
  return { title: `Read juz ${(await params).juz}` };
}

export default function ReadPage({ params }: PageProps<'/read/[juz]'>) {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center gap-2 text-ink-3"><Spinner /> Opening the reading</div>}>
      <Reader params={params} />
    </Suspense>
  );
}
