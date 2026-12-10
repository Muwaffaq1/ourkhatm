import { Suspense } from 'react';
import type { Metadata } from 'next';
import { JoinScreen, JoinSkeleton } from './join-screen';

const FALLBACK = { title: 'Join a khatm circle', description: 'You’ve been invited to read a juz. Open the link, add your name, and claim one.' };

/** An invite link previews as the circle it opens: its name, who started it, and what's left. */
export async function generateMetadata({ params }: PageProps<'/join/[code]'>): Promise<Metadata> {
  const { code } = await params;
  const p = await circlePreview(code);
  if (!p) return { ...FALLBACK, openGraph: { ...FALLBACK, images: OG }, twitter: { card: 'summary_large_image', images: OG } };
  const word = p.split_by === 'hizb' ? 'hizb' : 'juz';
  const total = p.split_by === 'hizb' ? 60 : 30;
  const left = total - p.completed;
  const who = p.organiser_name ? `${p.organiser_name} invited you` : 'You’re invited';
  const description = p.status === 'completed'
    ? `This khatm is complete, alhamdulillah. ${p.participants} read it together.`
    : `${who} to read the Qur’an together. ${left === total ? `All ${total}` : left} ${word} to go. Tap your name and pick yours.`;
  const title = `Join “${p.name}”`;
  return { title, description, openGraph: { title, description, images: OG }, twitter: { card: 'summary_large_image', title, description, images: OG } };
}

const OG = [{ url: '/og.png', width: 1200, height: 630, alt: 'ourkhatm: a circle’s 30 juz filling in as each person reads theirs' }];

type InvitePreview = { name: string; organiser_name: string | null; status: string; participants: number; completed: number; split_by: string };

/** Reads the public preview with the publishable key only: no session, nothing stored. */
async function circlePreview(code: string): Promise<InvitePreview | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !/^[\w-]{6,40}$/.test(code)) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/circle_preview`, {
      method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_invite_code: code }), cache: 'no-store', signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as InvitePreview[];
    return rows[0] ?? null;
  } catch { return null; }
}

export default function JoinPage({ params }: PageProps<'/join/[code]'>) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[480px] px-5 pt-20"><JoinSkeleton /></div>}>
      <JoinScreen params={params} />
    </Suspense>
  );
}
