'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

export type Circle = {
  id: string; name: string; description: string | null; invite_code: string; created_by: string;
  target_date: string | null; target_label: 'night_27' | 'eid' | 'custom' | null;
  status: 'active' | 'completed' | 'archived'; created_at: string; completed_at: string | null;
  join_deadline: string | null; split_by: 'juz' | 'hizb';
  /** The short code to read out. Older databases without the join code migration leave this out. */
  join_code?: string;
};
export type Member = {
  id: string; circle_id: string; user_id: string | null; display_name: string;
  role: 'organiser' | 'participant'; status: 'active' | 'invited' | 'removed'; joined_at: string; last_active_at: string;
};
export type Assignment = {
  id: string; circle_id: string; juz_number: number; participant_id: string | null;
  status: 'available' | 'in_progress' | 'completed'; claimed_at: string | null; completed_at: string | null;
};
export type Activity = {
  id: string; circle_id: string; actor_id: string | null; activity_type: string;
  juz_number: number | null; metadata: Record<string, unknown>; created_at: string;
};
export type Reminder = {
  id: string; circle_id: string; sender_id: string | null; recipient_id: string;
  message: string; read_at: string | null; created_at: string;
};
export type Preview = {
  circle_id: string; name: string; description: string | null; organiser_name: string | null;
  target_date: string | null; target_label: Circle['target_label']; status: Circle['status'];
  participants: number; completed: number; in_progress: number; available: number; is_member: boolean;
  /** Older databases without the hizb migration leave this out; treat that as juz. */
  split_by?: 'juz' | 'hizb';
};

const MESSAGES: Record<string, string> = {
  PLACE_TAKEN: 'Someone has already taken that place. Pick another, or join with your own name.',
  NAME_TOO_LONG: 'Keep each name under 40 characters.',
  INVALID_DEADLINE: 'Pick a join deadline between 1 hour and 30 days.',
  SESSION_EXPIRED: 'Your session ended. Refresh the page to carry on.',
  NOT_A_MEMBER: 'You’re not in this circle yet. Join it first.',
  INVALID_INVITE_CODE: 'That invite link doesn’t match any circle. Ask for a fresh link.',
  INVALID_PERMISSION: 'Only the organiser can do that.',
  ORGANISER_CANNOT_LEAVE: 'You started this circle, so you can’t leave it. You can delete it instead.',
  JUZ_NOT_FOUND: 'That part of the Qur’an doesn’t exist.',
  INVALID_SPLIT: 'Choose juz or hizb.',
  MEMBER_NOT_FOUND: 'That reader has left the circle.',
  CIRCLE_COMPLETED: 'This khatm is already complete.',
  JUZ_ALREADY_CLAIMED: 'Someone just claimed that one. Pick another.',
  JUZ_ALREADY_COMPLETED: 'That part is already completed.',
  NOT_ASSIGNMENT_OWNER: 'That part belongs to someone else.',
  NUDGE_TOO_SOON: 'You already sent them a reminder today. Try again tomorrow.',
  INVALID_RECOVERY_CODE: 'That code didn’t work. Check it and try again.',
};

export function errorMessage(err: unknown): string {
  const raw = err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : String(err ?? '');
  const code = Object.keys(MESSAGES).find((k) => raw.includes(k));
  if (code) return MESSAGES[code];
  if (/fetch|network/i.test(raw)) return 'You seem to be offline. Check your connection and try again.';
  return 'Something went wrong. Please try again.';
}

export function hasCode(err: unknown, code: string) {
  return !!err && typeof err === 'object' && 'message' in err && String((err as { message: unknown }).message).includes(code);
}

/** Every visitor gets an anonymous Supabase user the first time they act. No sign-up wall. */
let signingIn: Promise<string> | null = null;
export function ensureSession() {
  // Several parts of a page can ask at once; they must share one anonymous user, not make two.
  signingIn ??= startSession().finally(() => { signingIn = null; });
  return signingIn;
}

async function startSession() {
  const supabase = supabaseBrowser();
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: signed, error } = await supabase.auth.signInAnonymously();
  if (error || !signed.user) throw error ?? new Error('SESSION_EXPIRED');
  return signed.user.id;
}

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabaseBrowser().rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export async function getPreview(code: string): Promise<Preview | null> {
  const rows = await rpc<Preview[]>('circle_preview', { p_invite_code: code });
  return rows?.[0] ?? null;
}

/** A circle code is 8 letters and numbers, shown as ABCD-EFGH. Spaces, dashes and capitals don't matter. */
export const showJoinCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
export const isJoinCode = (text: string) => /^[a-z0-9]{4}[\s\u2010-\u2015-]*[a-z0-9]{4}$/i.test(text.trim());

/** The invite link code behind a typed circle code, or null if no circle has it. */
export function inviteForJoinCode(code: string) {
  return rpc<string | null>('invite_for_join_code', { p_code: code });
}

/** A place the organiser set up for someone who hasn't joined yet. */
export type OpenPlace = { member_id: string; display_name: string; juz: number[] };

export async function getOpenPlaces(code: string): Promise<OpenPlace[]> {
  return (await rpc<OpenPlace[]>('circle_open_places', { p_invite_code: code })) ?? [];
}

export type CircleState =
  | { phase: 'loading' }
  | { phase: 'not_found' }
  | { phase: 'not_member'; code: string }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; circle: Circle; members: Member[]; juz: Assignment[]; activity: Activity[]; reminders: Reminder[]; userId: string };

type Ready = Extract<CircleState, { phase: 'ready' }>;
type Table = 'circles' | 'circle_members' | 'juz_assignments' | 'circle_activities' | 'reminders';

/** Loads a circle and keeps it live with Supabase Realtime. */
export function useCircle(code: string) {
  const [state, setState] = useState<CircleState>({ phase: 'loading' });
  const circleId = useRef<string | null>(null);

  const load = useCallback(async (table: Table, id: string) => {
    const s = supabaseBrowser();
    switch (table) {
      case 'circles': {
        const { data, error } = await s.from('circles').select('*').eq('id', id).single();
        if (error) throw error;
        return { circle: data as Circle };
      }
      case 'circle_members': {
        const { data, error } = await s.from('circle_members').select('*').eq('circle_id', id).in('status', ['active', 'invited']).order('joined_at');
        if (error) throw error;
        return { members: data as Member[] };
      }
      case 'juz_assignments': {
        const { data, error } = await s.from('juz_assignments').select('*').eq('circle_id', id).order('juz_number');
        if (error) throw error;
        return { juz: data as Assignment[] };
      }
      case 'circle_activities': {
        const { data, error } = await s.from('circle_activities').select('*').eq('circle_id', id).order('created_at', { ascending: false }).limit(40);
        if (error) throw error;
        return { activity: data as Activity[] };
      }
      case 'reminders': {
        const { data, error } = await s.from('reminders').select('*').eq('circle_id', id).order('created_at', { ascending: false }).limit(20);
        if (error) throw error;
        return { reminders: data as Reminder[] };
      }
    }
  }, []);

  const refresh = useCallback(async (tables: Table[]) => {
    const id = circleId.current;
    if (!id) return;
    try {
      const parts = await Promise.all(tables.map((t) => load(t, id)));
      setState((prev) => (prev.phase === 'ready' ? ({ ...prev, ...Object.assign({}, ...parts) } as Ready) : prev));
    } catch {
      // The circle may have been deleted, or you're no longer in it. Otherwise keep the
      // last good state; the next event retries.
      const preview = await getPreview(code).catch(() => undefined);
      if (preview === null) setState({ phase: 'not_found' });
      else if (preview && !preview.is_member) setState({ phase: 'not_member', code });
    }
  }, [load, code]);

  useEffect(() => {
    let cancelled = false;
    const supabase = supabaseBrowser();
    let channel: ReturnType<typeof supabase.channel> | undefined;
    const timers = new Map<Table, ReturnType<typeof setTimeout>>();

    (async () => {
      try {
        const userId = await ensureSession();
        const preview = await getPreview(code);
        if (cancelled) return;
        if (!preview) return setState({ phase: 'not_found' });
        if (!preview.is_member) return setState({ phase: 'not_member', code });
        const id = preview.circle_id;
        circleId.current = id;
        const tables: Table[] = ['circles', 'circle_members', 'juz_assignments', 'circle_activities', 'reminders'];
        const parts = await Promise.all(tables.map((t) => load(t, id)));
        if (cancelled) return;
        setState({ phase: 'ready', userId, ...Object.assign({}, ...parts) } as Ready);

        const queue = (t: Table) => {
          clearTimeout(timers.get(t));
          timers.set(t, setTimeout(() => refresh([t]), 120));
        };
        channel = supabase.channel(`circle:${id}`);
        for (const t of tables) {
          channel.on('postgres_changes' as never, { event: '*', schema: 'public', table: t, filter: t === 'circles' ? `id=eq.${id}` : `circle_id=eq.${id}` } as never, () => queue(t));
        }
        channel.subscribe();
      } catch (err) {
        if (!cancelled) setState({ phase: 'error', message: errorMessage(err) });
      }
    })();

    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh(['circles', 'circle_members', 'juz_assignments', 'circle_activities', 'reminders']);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      timers.forEach(clearTimeout);
      if (channel) supabase.removeChannel(channel);
    };
  }, [code, load, refresh]);

  /** Apply a local change straight away; the server result arrives over Realtime. */
  const patchJuz = useCallback((n: number, patch: Partial<Assignment>) => {
    setState((prev) => (prev.phase === 'ready' ? { ...prev, juz: prev.juz.map((j) => (j.juz_number === n ? { ...j, ...patch } : j)) } : prev));
  }, []);

  return { state, refresh, patchJuz };
}
