import { Suspense } from 'react';
import type { Metadata } from 'next';
import { JoinScreen, JoinSkeleton } from './join-screen';

export const metadata: Metadata = { title: 'Join a khatm circle', description: 'You’ve been invited to read a juz. Open the link, add your name, and claim one.' };

export default function JoinPage({ params }: PageProps<'/join/[code]'>) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[480px] px-5 pt-20"><JoinSkeleton /></div>}>
      <JoinScreen params={params} />
    </Suspense>
  );
}
