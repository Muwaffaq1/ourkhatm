'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Chip, cn } from '@/components/ui';

type Mine = { name: string; code: string }[];

// One fetch shared by the header button and the hero link.
let pending: Promise<Mine> | null = null;
function loadMine(): Promise<Mine> {
  pending ??= (async () => {
    const s = supabaseBrowser();
    const { data: session } = await s.auth.getSession();
    if (!session.session) return [];
    const { data, error } = await s
      .from('circle_members')
      .select('circles(name, invite_code)')
      .eq('user_id', session.session.user.id)
      .eq('status', 'active')
      .order('joined_at', { ascending: false });
    if (error) return [];
    return ((data ?? []) as unknown as { circles: { name: string; invite_code: string } | null }[])
      .filter((r) => r.circles)
      .map((r) => ({ name: r.circles!.name, code: r.circles!.invite_code }));
  })().catch(() => []);
  return pending;
}

function useMine() {
  const [mine, setMine] = useState<Mine | null>(null);
  useEffect(() => { let on = true; loadMine().then((m) => on && setMine(m)); return () => { on = false; }; }, []);
  return mine;
}

/** The header's way in: a solid pill, with a count once we know you have circles. */
export function YourCirclesButton() {
  const mine = useMine();
  const count = mine?.length ?? 0;
  return (
    <Link href="/circles"
      className="inline-flex h-10 items-center gap-2 rounded-full bg-white pr-4 pl-3 text-[14px] font-semibold text-ink shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-colors duration-150 ease-out hover:bg-white/90">
      <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="currentColor">
        <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.6" /><rect x="9" y="1.5" width="5.5" height="5.5" rx="1.6" />
        <rect x="1.5" y="9" width="5.5" height="5.5" rx="1.6" /><rect x="9" y="9" width="5.5" height="5.5" rx="1.6" opacity=".45" />
      </svg>
      Your circles
      {count > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 text-[12px] font-semibold text-white tabular">{count}</span>}
    </Link>
  );
}

/**
 * Above the headline: for a returning reader, a link straight back to their circle
 * (or to the list if they have several). Same height as the chip it replaces, so nothing moves.
 */
export function ContinueChip({ children }: { children: React.ReactNode }) {
  const mine = useMine();
  if (!mine || mine.length === 0) return <Chip>{children}</Chip>;
  const one = mine.length === 1;
  return (
    <Link href={one ? `/circle/${mine[0].code}` : '/circles'}
      className={cn('inline-flex h-8 max-w-full items-center gap-2 rounded-full bg-white/[0.12] pr-2 pl-3.5 text-[13px] font-medium text-white',
        'shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14)] transition-colors duration-150 ease-out hover:bg-white/[0.18] motion-safe:animate-[fade-in_200ms_ease-out]')}>
      <span className="text-white/60">Continue</span>
      <span className="min-w-0 truncate">{one ? mine[0].name : `Your ${mine.length} circles`}</span>
      <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full bg-white text-ink">
        <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 2.5 8 6l-3.5 3.5" /></svg>
      </span>
    </Link>
  );
}
