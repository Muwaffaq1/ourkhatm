import { Suspense } from 'react';
import type { Metadata } from 'next';
import { CompleteScreen } from './complete-screen';

export const metadata: Metadata = { title: 'Khatm complete' };

export default function CompletePage({ params }: PageProps<'/circle/[code]/complete'>) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-paper" />}>
      <CompleteScreen params={params} />
    </Suspense>
  );
}
