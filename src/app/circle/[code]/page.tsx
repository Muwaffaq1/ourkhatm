import { Suspense } from 'react';
import type { Metadata } from 'next';
import { CircleScreen, CircleSkeleton } from './circle-screen';

export const metadata: Metadata = { title: 'Your khatm circle' };

export default function CirclePage({ params }: PageProps<'/circle/[code]'>) {
  return (
    <Suspense fallback={<CircleSkeleton />}>
      <CircleScreen params={params} />
    </Suspense>
  );
}
