-- OurKhatm initial schema
-- Principles (technical.md §21): the database is the authority on juz availability,
-- every circle has exactly 30 juz rows, and clients never write tables directly.
-- All mutations go through SECURITY DEFINER functions that check auth.uid().

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.circles (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  description  text check (description is null or char_length(description) <= 500),
  invite_code  text not null unique,
  created_by   uuid not null references auth.users(id) on delete restrict,
  target_date  date,
  target_label text check (target_label is null or target_label in ('night_27', 'eid', 'custom')),
  visibility   text not null default 'private' check (visibility in ('private', 'public')),
  status       text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  completed_at timestamptz,
  check ((status = 'completed') = (completed_at is not null))
);

create table public.circle_members (
  id             uuid primary key default gen_random_uuid(),
  circle_id      uuid not null references public.circles(id) on delete cascade,
  user_id        uuid not null references auth.users(id) on delete cascade,
  display_name   text not null check (char_length(btrim(display_name)) between 1 and 40),
  role           text not null default 'participant' check (role in ('organiser', 'participant')),
  status         text not null default 'active' check (status in ('active', 'removed')),
  joined_at      timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  unique (circle_id, user_id)
);
create index circle_members_user_idx on public.circle_members(user_id);

create table public.juz_assignments (
  id             uuid primary key default gen_random_uuid(),
  circle_id      uuid not null references public.circles(id) on delete cascade,
  juz_number     smallint not null check (juz_number between 1 and 30),
  participant_id uuid references public.circle_members(id) on delete set null,
  status         text not null default 'available' check (status in ('available', 'in_progress', 'completed')),
  claimed_at     timestamptz,
  completed_at   timestamptz,
  updated_at     timestamptz not null default now(),
  unique (circle_id, juz_number),
  check ((status = 'available') = (participant_id is null)),
  check ((status = 'completed') = (completed_at is not null))
);
create index juz_assignments_participant_idx on public.juz_assignments(participant_id);

create table public.circle_activities (
  id            uuid primary key default gen_random_uuid(),
  circle_id     uuid not null references public.circles(id) on delete cascade,
  actor_id      uuid references public.circle_members(id) on delete set null,
  activity_type text not null check (activity_type in (
    'circle_created', 'participant_joined', 'juz_claimed', 'juz_completed',
    'juz_uncompleted', 'juz_released', 'juz_reassigned', 'circle_completed', 'circle_reopened')),
  juz_number    smallint check (juz_number is null or juz_number between 1 and 30),
  metadata      jsonb not null default '{}',
  created_at    timestamptz not null default now()
);
create index circle_activities_circle_idx on public.circle_activities(circle_id, created_at desc);

create table public.reminders (
  id            uuid primary key default gen_random_uuid(),
  circle_id     uuid not null references public.circles(id) on delete cascade,
  sender_id     uuid references public.circle_members(id) on delete set null,
  recipient_id  uuid not null references public.circle_members(id) on delete cascade,
  message       text not null check (char_length(btrim(message)) between 1 and 300),
  reminder_type text not null default 'organiser_nudge' check (reminder_type in ('organiser_nudge', 'personal')),
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index reminders_recipient_idx on public.reminders(recipient_id, created_at desc);

create table public.participant_recovery_tokens (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '180 days',
  used_at    timestamptz
);

-- ---------------------------------------------------------------------------
-- Row Level Security: read-only for members, no direct writes for anyone.
-- ---------------------------------------------------------------------------

alter table public.circles                     enable row level security;
alter table public.circle_members              enable row level security;
alter table public.juz_assignments             enable row level security;
alter table public.circle_activities           enable row level security;
alter table public.reminders                   enable row level security;
alter table public.participant_recovery_tokens enable row level security;

create or replace function public.is_circle_member(p_circle uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from circle_members
    where circle_id = p_circle and user_id = auth.uid() and status = 'active');
$$;

create policy "members read circle" on public.circles
  for select to authenticated using (public.is_circle_member(id));
create policy "members read members" on public.circle_members
  for select to authenticated using (public.is_circle_member(circle_id));
create policy "members read juz" on public.juz_assignments
  for select to authenticated using (public.is_circle_member(circle_id));
create policy "members read activity" on public.circle_activities
  for select to authenticated using (public.is_circle_member(circle_id));
create policy "recipient or sender reads reminder" on public.reminders
  for select to authenticated using (
    exists (select 1 from public.circle_members m
            where m.id in (reminders.recipient_id, reminders.sender_id)
              and m.user_id = auth.uid() and m.status = 'active'));
-- participant_recovery_tokens: no policies at all (functions only).

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

create or replace function public._active_member(p_circle uuid)
returns public.circle_members language plpgsql volatile security definer set search_path = public as $$
declare m circle_members;
begin
  if auth.uid() is null then raise exception 'SESSION_EXPIRED'; end if;
  select * into m from circle_members
   where circle_id = p_circle and user_id = auth.uid() and status = 'active';
  if not found then raise exception 'NOT_A_MEMBER'; end if;
  update circle_members set last_active_at = now() where id = m.id;
  return m;
end $$;

create or replace function public._new_invite_code()
returns text language sql volatile set search_path = public, extensions as $$
  -- 72 bits of randomness, URL-safe, 12 characters.
  select translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/', '-_');
$$;

-- ---------------------------------------------------------------------------
-- Public preview (no participant names: technical.md §12)
-- ---------------------------------------------------------------------------

create or replace function public.circle_preview(p_invite_code text)
returns table (
  circle_id uuid, name text, description text, organiser_name text,
  target_date date, target_label text, status text,
  participants int, completed int, in_progress int, available int, is_member boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.description,
         (select display_name from circle_members where circle_id = c.id and role = 'organiser' and status = 'active' order by joined_at limit 1),
         c.target_date, c.target_label, c.status,
         (select count(*)::int from circle_members where circle_id = c.id and status = 'active'),
         (select count(*)::int from juz_assignments where circle_id = c.id and status = 'completed'),
         (select count(*)::int from juz_assignments where circle_id = c.id and status = 'in_progress'),
         (select count(*)::int from juz_assignments where circle_id = c.id and status = 'available'),
         public.is_circle_member(c.id)
    from circles c
   where c.invite_code = p_invite_code and c.status <> 'archived';
$$;

-- ---------------------------------------------------------------------------
-- Circle lifecycle
-- ---------------------------------------------------------------------------

create or replace function public.create_circle(
  p_name text, p_organiser_name text, p_description text default null,
  p_target_date date default null, p_target_label text default null)
returns table (circle_id uuid, invite_code text)
language plpgsql security definer set search_path = public as $$
declare c_id uuid; code text; m_id uuid;
begin
  if auth.uid() is null then raise exception 'SESSION_EXPIRED'; end if;
  loop
    code := public._new_invite_code();
    exit when not exists (select 1 from circles where circles.invite_code = code);
  end loop;
  insert into circles (name, description, invite_code, created_by, target_date, target_label)
  values (btrim(p_name), nullif(btrim(p_description), ''), code, auth.uid(), p_target_date, p_target_label)
  returning id into c_id;
  insert into circle_members (circle_id, user_id, display_name, role)
  values (c_id, auth.uid(), btrim(p_organiser_name), 'organiser') returning id into m_id;
  insert into juz_assignments (circle_id, juz_number)
  select c_id, n from generate_series(1, 30) n;
  insert into circle_activities (circle_id, actor_id, activity_type) values (c_id, m_id, 'circle_created');
  return query select c_id, code;
end $$;

create or replace function public.join_circle(p_invite_code text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare c circles; m circle_members;
begin
  if auth.uid() is null then raise exception 'SESSION_EXPIRED'; end if;
  select * into c from circles where invite_code = p_invite_code and status <> 'archived';
  if not found then raise exception 'INVALID_INVITE_CODE'; end if;
  select * into m from circle_members where circle_id = c.id and user_id = auth.uid();
  if found then
    if m.status = 'removed' then raise exception 'INVALID_PERMISSION'; end if;
    return m.id; -- already a member: return existing membership
  end if;
  insert into circle_members (circle_id, user_id, display_name)
  values (c.id, auth.uid(), btrim(p_display_name)) returning * into m;
  insert into circle_activities (circle_id, actor_id, activity_type) values (c.id, m.id, 'participant_joined');
  return m.id;
end $$;

create or replace function public.update_circle(
  p_circle uuid, p_name text, p_description text, p_target_date date, p_target_label text)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members;
begin
  me := public._active_member(p_circle);
  if me.role <> 'organiser' then raise exception 'INVALID_PERMISSION'; end if;
  update circles set name = btrim(p_name), description = nullif(btrim(p_description), ''),
         target_date = p_target_date, target_label = p_target_label, updated_at = now()
   where id = p_circle;
end $$;

-- ---------------------------------------------------------------------------
-- Juz engine. Each mutation is one guarded UPDATE: Postgres row locks make
-- concurrent claims serialise, so exactly one succeeds (technical.md §7).
-- ---------------------------------------------------------------------------

create or replace function public.claim_juz(p_circle uuid, p_juz smallint)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members; c_status text;
begin
  me := public._active_member(p_circle);
  if p_juz not between 1 and 30 then raise exception 'JUZ_NOT_FOUND'; end if;
  select status into c_status from circles where id = p_circle;
  if c_status <> 'active' then raise exception 'CIRCLE_COMPLETED'; end if;
  update juz_assignments
     set status = 'in_progress', participant_id = me.id, claimed_at = now(), updated_at = now()
   where circle_id = p_circle and juz_number = p_juz and status = 'available';
  if not found then raise exception 'JUZ_ALREADY_CLAIMED'; end if;
  insert into circle_activities (circle_id, actor_id, activity_type, juz_number)
  values (p_circle, me.id, 'juz_claimed', p_juz);
end $$;

create or replace function public.release_juz(p_circle uuid, p_juz smallint)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members; a juz_assignments;
begin
  me := public._active_member(p_circle);
  select * into a from juz_assignments where circle_id = p_circle and juz_number = p_juz for update;
  if not found then raise exception 'JUZ_NOT_FOUND'; end if;
  if a.status = 'completed' then raise exception 'JUZ_ALREADY_COMPLETED'; end if;
  if a.status <> 'in_progress' then raise exception 'NOT_ASSIGNMENT_OWNER'; end if;
  if a.participant_id <> me.id and me.role <> 'organiser' then raise exception 'NOT_ASSIGNMENT_OWNER'; end if;
  update juz_assignments
     set status = 'available', participant_id = null, claimed_at = null, updated_at = now()
   where id = a.id;
  insert into circle_activities (circle_id, actor_id, activity_type, juz_number, metadata)
  values (p_circle, me.id, case when a.participant_id = me.id then 'juz_released' else 'juz_reassigned' end, p_juz,
          jsonb_build_object('previous_participant_id', a.participant_id));
end $$;

create or replace function public.complete_juz(p_circle uuid, p_juz smallint)
returns boolean -- true when this completion finished the khatm
language plpgsql security definer set search_path = public as $$
declare me circle_members; done int; finished boolean := false;
begin
  me := public._active_member(p_circle);
  update juz_assignments
     set status = 'completed', completed_at = now(), updated_at = now()
   where circle_id = p_circle and juz_number = p_juz and status = 'in_progress' and participant_id = me.id;
  if not found then
    if exists (select 1 from juz_assignments where circle_id = p_circle and juz_number = p_juz and status = 'completed')
      then raise exception 'JUZ_ALREADY_COMPLETED'; end if;
    raise exception 'NOT_ASSIGNMENT_OWNER';
  end if;
  insert into circle_activities (circle_id, actor_id, activity_type, juz_number)
  values (p_circle, me.id, 'juz_completed', p_juz);

  -- Idempotent completion: lock the circle row, then only the first caller flips it.
  perform 1 from circles where id = p_circle for update;
  select count(*) into done from juz_assignments where circle_id = p_circle and status = 'completed';
  if done = 30 then
    update circles set status = 'completed', completed_at = now(), updated_at = now()
     where id = p_circle and status = 'active';
    if found then
      insert into circle_activities (circle_id, actor_id, activity_type) values (p_circle, me.id, 'circle_completed');
      finished := true;
    end if;
  end if;
  return finished;
end $$;

-- Undo an accidental completion (prd.md §7.5). Allowed while the khatm is still open.
create or replace function public.uncomplete_juz(p_circle uuid, p_juz smallint)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members; c_status text;
begin
  me := public._active_member(p_circle);
  select status into c_status from circles where id = p_circle for update;
  if c_status <> 'active' then raise exception 'CIRCLE_COMPLETED'; end if;
  update juz_assignments set status = 'in_progress', completed_at = null, updated_at = now()
   where circle_id = p_circle and juz_number = p_juz and status = 'completed' and participant_id = me.id;
  if not found then raise exception 'NOT_ASSIGNMENT_OWNER'; end if;
  insert into circle_activities (circle_id, actor_id, activity_type, juz_number)
  values (p_circle, me.id, 'juz_uncompleted', p_juz);
end $$;

-- ---------------------------------------------------------------------------
-- Gentle nudges (in-app only for the MVP)
-- ---------------------------------------------------------------------------

create or replace function public.send_nudge(p_circle uuid, p_recipient uuid, p_message text)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members;
begin
  me := public._active_member(p_circle);
  if me.role <> 'organiser' then raise exception 'INVALID_PERMISSION'; end if;
  if not exists (select 1 from circle_members where id = p_recipient and circle_id = p_circle and status = 'active')
    then raise exception 'NOT_A_MEMBER'; end if;
  -- At most one nudge per recipient per 24 hours: encouragement, not pressure.
  if exists (select 1 from reminders where recipient_id = p_recipient and created_at > now() - interval '24 hours')
    then raise exception 'NUDGE_TOO_SOON'; end if;
  insert into reminders (circle_id, sender_id, recipient_id, message)
  values (p_circle, me.id, p_recipient, btrim(p_message));
end $$;

create or replace function public.mark_reminders_read(p_circle uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members;
begin
  me := public._active_member(p_circle);
  update reminders set read_at = now() where recipient_id = me.id and read_at is null;
end $$;

-- ---------------------------------------------------------------------------
-- Recovery codes: plaintext shown once, only a SHA-256 hash is stored.
-- Redeeming moves the old anonymous user's memberships onto the current one.
-- ---------------------------------------------------------------------------

create or replace function public.create_recovery_code()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare raw text;
begin
  if auth.uid() is null then raise exception 'SESSION_EXPIRED'; end if;
  -- 80 bits, Crockford-ish alphabet without look-alike characters, grouped for reading aloud.
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 31), 1), '')
    into raw
    from (select extensions.gen_random_bytes(16) b) s, generate_series(0, 15) i;
  raw := substr(raw,1,4) || '-' || substr(raw,5,4) || '-' || substr(raw,9,4) || '-' || substr(raw,13,4);
  update participant_recovery_tokens set used_at = now() where user_id = auth.uid() and used_at is null;
  insert into participant_recovery_tokens (user_id, token_hash)
  values (auth.uid(), encode(extensions.digest(raw, 'sha256'), 'hex'));
  return raw;
end $$;

create or replace function public.redeem_recovery_code(p_code text)
returns int -- number of circles restored
language plpgsql security definer set search_path = public, extensions as $$
declare t participant_recovery_tokens; moved int;
begin
  if auth.uid() is null then raise exception 'SESSION_EXPIRED'; end if;
  select * into t from participant_recovery_tokens
   where token_hash = encode(extensions.digest(upper(btrim(p_code)), 'sha256'), 'hex')
     and used_at is null and expires_at > now()
   for update;
  if not found then raise exception 'INVALID_RECOVERY_CODE'; end if;
  if t.user_id = auth.uid() then return 0; end if;
  -- Skip circles the current user already belongs to.
  update circle_members m set user_id = auth.uid()
   where m.user_id = t.user_id
     and not exists (select 1 from circle_members x where x.circle_id = m.circle_id and x.user_id = auth.uid());
  get diagnostics moved = row_count;
  update participant_recovery_tokens set used_at = now() where id = t.id;
  return moved;
end $$;

-- ---------------------------------------------------------------------------
-- Grants: anon/authenticated may only call functions, never write tables.
-- Supabase anonymous sign-ins use the "authenticated" role.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
grant select on public.circles, public.circle_members, public.juz_assignments,
                public.circle_activities, public.reminders to authenticated;

revoke execute on all functions in schema public from public, anon;
revoke execute on function public._active_member(uuid), public._new_invite_code() from authenticated;
grant execute on function
  public.is_circle_member(uuid),
  public.circle_preview(text),
  public.create_circle(text, text, text, date, text),
  public.join_circle(text, text),
  public.update_circle(uuid, text, text, date, text),
  public.claim_juz(uuid, smallint),
  public.release_juz(uuid, smallint),
  public.complete_juz(uuid, smallint),
  public.uncomplete_juz(uuid, smallint),
  public.send_nudge(uuid, uuid, text),
  public.mark_reminders_read(uuid),
  public.create_recovery_code(),
  public.redeem_recovery_code(text)
to authenticated;
-- Invite previews must work before someone has a session.
grant execute on function public.circle_preview(text) to anon;

-- ---------------------------------------------------------------------------
-- Realtime (postgres_changes respects the RLS select policies above)
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table
  public.circles, public.circle_members, public.juz_assignments, public.circle_activities, public.reminders;
