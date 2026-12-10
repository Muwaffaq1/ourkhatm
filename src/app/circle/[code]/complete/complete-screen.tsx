'use client';
import { use, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Celebration } from '@/components/celebration';
import { buttonClass } from '@/components/ui';
import { useCircle } from '@/lib/khatm/client';

export function CompleteScreen({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const { state } = useCircle(code);

  useEffect(() => {
    if (state.phase === 'not_member') router.replace(`/join/${code}`);
  }, [state.phase, code, router]);

  if (state.phase !== 'ready') {
    if (state.phase === 'not_found' || state.phase === 'error') {
      return (
        <div className="grid min-h-dvh place-items-center px-6 text-center">
          <div><p className="font-display text-2xl">We couldn’t open this celebration.</p><Link href="/" className={buttonClass('secondary', 'md', 'mt-6')}>Go home</Link></div>
        </div>
      );
    }
    return <div className="min-h-dvh" aria-busy="true" />;
  }

  if (state.circle.status !== 'completed') {
    const done = state.juz.filter((j) => j.status === 'completed').length;
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="font-display text-[30px] font-semibold">Not quite there yet</p>
          <p className="mt-2 text-ink-2">{done} of {state.juz.length} {state.juz.length === 60 ? 'hizb' : 'juz'} are complete. The celebration opens when all of them are read.</p>
          <Link href={`/circle/${code}`} className={buttonClass('primary', 'md', 'mt-6')}>Back to the circle</Link>
        </div>
      </div>
    );
  }

  return <Celebration circleName={state.circle.name} members={state.members} completedAt={state.circle.completed_at} code={code} />;
}
