'use client';
import { useEffect } from 'react';
import { ensureSession, rpc } from '@/lib/khatm/client';

const COOKIE = 'ok_handover';

/** Finishes a move from the old address: brings the visitor's circles over, then reloads to show them. */
export function HandoverFinisher() {
  useEffect(() => {
    const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`));
    if (!match) return;
    document.cookie = `${COOKIE}=; Max-Age=0; Path=/; Secure; SameSite=Lax`;
    (async () => {
      try {
        await ensureSession();
        const moved = await rpc<number>('redeem_recovery_code', { p_code: decodeURIComponent(match[1]) });
        if (moved > 0) window.location.reload();
      } catch {
        // The old address still holds their circles and will try again on their next visit there.
      }
    })();
  }, []);
  return null;
}
