// Live checks against the Supabase project: anonymous auth, RLS, and juz claim races.
// Usage: node --env-file=.env.local scripts/check-supabase.mjs
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) failed++; };
const user = async () => { const c = client(); const { error } = await c.auth.signInAnonymously(); if (error) throw error; return c; };

const organiser = await user(), a = await user(), b = await user(), stranger = await user();
ok(true, 'four anonymous users signed in');

const { data: created, error: ce } = await organiser.rpc('create_circle', { p_name: 'Live check circle', p_organiser_name: 'Organiser' });
ok(!ce && created?.[0]?.invite_code, 'organiser creates circle ' + (ce?.message ?? ''));
const { circle_id, invite_code } = created[0];

const { data: pv } = await client().rpc('circle_preview', { p_invite_code: invite_code });
ok(pv?.[0]?.available === 30 && pv[0].organiser_name === 'Organiser', 'logged-out visitor sees preview counts');

for (const [c, n] of [[a, 'Amina'], [b, 'Bilal']]) await c.rpc('join_circle', { p_invite_code: invite_code, p_display_name: n });

const { data: strangerJuz } = await stranger.from('juz_assignments').select('*').eq('circle_id', circle_id);
ok(strangerJuz?.length === 0, 'non-member reads no juz (RLS)');
const { data: memberJuz } = await a.from('juz_assignments').select('*').eq('circle_id', circle_id);
ok(memberJuz?.length === 30, 'member reads all 30 juz');

const { error: directWrite } = await a.from('juz_assignments').update({ status: 'completed' }).eq('circle_id', circle_id);
const { data: afterWrite } = await a.from('juz_assignments').select('status').eq('circle_id', circle_id).eq('status', 'completed');
ok(directWrite && afterWrite?.length === 0, 'direct table write is refused');
const { error: directInsert } = await a.from('circle_members').insert({ circle_id, user_id: (await a.auth.getUser()).data.user.id, display_name: 'x' });
ok(!!directInsert, 'direct member insert is refused');

// Race: Amina and Bilal claim the same juz at the same moment, 15 times.
let races = 0, clean = 0;
for (let juz = 1; juz <= 15; juz++) {
  const results = await Promise.all([a, b].map((c) => c.rpc('claim_juz', { p_circle: circle_id, p_juz: juz })));
  const wins = results.filter((r) => !r.error).length;
  const losers = results.filter((r) => r.error?.message === 'JUZ_ALREADY_CLAIMED').length;
  races++; if (wins === 1 && losers === 1) clean++;
}
ok(clean === races, `simultaneous claims: exactly one winner in ${clean}/${races} races`);

const { data: rows } = await organiser.from('juz_assignments').select('juz_number, participant_id').eq('circle_id', circle_id).lte('juz_number', 15);
ok(rows.every((r) => r.participant_id), 'every raced juz has exactly one owner');

const { error: notMine } = await organiser.rpc('complete_juz', { p_circle: circle_id, p_juz: 1 });
ok(notMine?.message === 'NOT_ASSIGNMENT_OWNER', 'organiser cannot complete someone else\'s juz');
const { error: strangerClaim } = await stranger.rpc('claim_juz', { p_circle: circle_id, p_juz: 20 });
ok(strangerClaim?.message === 'NOT_A_MEMBER', 'non-member cannot claim');

// Finish the khatm with concurrent completions; the circle must complete exactly once.
const mine = async (c) => (await c.from('juz_assignments').select('juz_number, participant_id, circle_members!inner(user_id)').eq('circle_id', circle_id).eq('circle_members.user_id', (await c.auth.getUser()).data.user.id)).data.map((r) => r.juz_number);
for (let juz = 16; juz <= 30; juz++) await organiser.rpc('claim_juz', { p_circle: circle_id, p_juz: juz });
const jobs = [];
for (const c of [organiser, a, b]) for (const j of await mine(c)) jobs.push(c.rpc('complete_juz', { p_circle: circle_id, p_juz: j }));
const done = await Promise.all(jobs);
ok(done.every((r) => !r.error), 'all 30 completions succeed ' + (done.find((r) => r.error)?.error.message ?? ''));
ok(done.filter((r) => r.data === true).length === 1, 'exactly one completion reports the khatm finished');
const { data: circ } = await organiser.from('circles').select('status').eq('id', circle_id).single();
ok(circ.status === 'completed', 'circle marked completed');
const { count } = await organiser.from('circle_activities').select('*', { count: 'exact', head: true }).eq('circle_id', circle_id).eq('activity_type', 'circle_completed');
ok(count === 1, 'one circle_completed activity');

console.log(failed ? `\n${failed} check(s) failed` : '\nall live checks passed');
process.exit(failed ? 1 : 0);
