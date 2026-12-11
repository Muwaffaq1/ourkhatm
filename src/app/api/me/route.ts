import { enabled, getSession } from '@/lib/quran/qid';
import { noStore } from '@/lib/quran/qid-http';

/** Whether Quran ID is on for this site, and whether this reader is signed in. */
export async function GET() {
  if (!enabled()) return Response.json({ enabled: false, signedIn: false }, { headers: noStore });
  const s = await getSession();
  return Response.json({ enabled: true, signedIn: !!s, name: s?.name ?? null }, { headers: noStore });
}
