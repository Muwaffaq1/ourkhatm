-- Group setup at creation.
-- The organiser adds people by name when creating a circle. Each one becomes an
-- "invited" member with no account yet, and the 30 juz are split between everyone
-- in contiguous blocks. People open the one shared link and tap their name to take
-- their place. If someone hasn't joined by the circle's join deadline, their juz
-- are shared out to the people who have.

-- Invited members have no user until they take their place.
alter table public.circle_members alter column user_id drop not null;
alter table public.circle_members drop constraint if exists circle_members_status_check;
alter table public.circle_members add constraint circle_members_status_check
  check (status in ('active', 'invited', 'removed'));
alter table public.circle_members add constraint circle_members_invited_has_no_user
  check ((status = 'invited') = (user_id is null));

alter table public.circles add column if not exists join_deadline timestamptz;

alter table public.circle_activities drop constraint if exists circle_activities_activity_type_check;
alter table public.circle_activities add constraint circle_activities_activity_type_check check (activity_type in (
  'circle_created', 'participant_joined', 'juz_claimed', 'juz_completed', 'juz_uncompleted',
  'juz_released', 'juz_reassigned', 'juz_assigned', 'juz_shared_out', 'circle_completed', 'circle_reopened'));

-- ---------------------------------------------------------------------------
-- Create a circle with people, split the juz, set the join deadline.
-- ---------------------------------------------------------------------------

drop function if exists public.create_circle(text, text, text, date, text);

create or replace function public.create_circle(
  p_name text, p_organiser_name text, p_description text default null,
  p_target_date date default null, p_target_label text default null,
  p_people text[] default '{}', p_include_organiser boolean default true, p_join_hours int default 48)
returns table (circle_id uuid, invite_code text)
language plpgsql security definer set search_path = public as $$
declare
  c_id uuid; code text; m_id uuid; readers uuid[] := '{}'; person text; pid uuid;
  people text[]; n int; base int; extra int; next_juz int := 1; take int; i int;
begin
  if auth.uid() is null then raise exception 'SESSION_EXPIRED'; end if;
  -- Clean the list: trimmed, non-empty, at most 29 people (so everyone can have a juz).
  select coalesce(array_agg(t), '{}') into people
    from (select btrim(x) t from unnest(coalesce(p_people, '{}')) x where btrim(x) <> '' limit 29) s;
  if exists (select 1 from unnest(people) x where char_length(x) > 40) then raise exception 'NAME_TOO_LONG'; end if;
  if p_join_hours is not null and p_join_hours not between 1 and 720 then raise exception 'INVALID_DEADLINE'; end if;

  loop
    code := public._new_invite_code();
    exit when not exists (select 1 from circles where circles.invite_code = code);
  end loop;
  insert into circles (name, description, invite_code, created_by, target_date, target_label, join_deadline)
  values (btrim(p_name), nullif(btrim(p_description), ''), code, auth.uid(), p_target_date, p_target_label,
          case when cardinality(people) > 0 and p_join_hours is not null then now() + make_interval(hours => p_join_hours) end)
  returning id into c_id;

  insert into circle_members (circle_id, user_id, display_name, role)
  values (c_id, auth.uid(), btrim(p_organiser_name), 'organiser') returning id into m_id;
  insert into juz_assignments (circle_id, juz_number) select c_id, g from generate_series(1, 30) g;
  insert into circle_activities (circle_id, actor_id, activity_type) values (c_id, m_id, 'circle_created');

  if cardinality(people) = 0 then return query select c_id, code; return; end if;

  if p_include_organiser then readers := array[m_id]; end if;
  foreach person in array people loop
    insert into circle_members (circle_id, user_id, display_name, status)
    values (c_id, null, person, 'invited') returning id into pid;
    readers := readers || pid;
  end loop;

  -- Contiguous blocks; the first (30 mod n) readers get one extra juz.
  n := cardinality(readers); base := 30 / n; extra := 30 % n;
  for i in 1..n loop
    take := base + case when i <= extra then 1 else 0 end;
    if take > 0 then
      update juz_assignments
         set status = 'in_progress', participant_id = readers[i], claimed_at = now(), updated_at = now()
       where juz_assignments.circle_id = c_id and juz_number between next_juz and next_juz + take - 1;
      next_juz := next_juz + take;
    end if;
  end loop;

  return query select c_id, code;
end $$;

-- ---------------------------------------------------------------------------
-- The places still waiting for someone (names + juz), for the join page.
-- Works before sign-in, like circle_preview. Only unclaimed places are listed.
-- ---------------------------------------------------------------------------

create or replace function public.circle_open_places(p_invite_code text)
returns table (member_id uuid, display_name text, juz smallint[])
language sql stable security definer set search_path = public as $$
  select m.id, m.display_name,
         coalesce((select array_agg(a.juz_number order by a.juz_number) from juz_assignments a
                    where a.participant_id = m.id and a.status <> 'completed'), '{}')
    from circles c join circle_members m on m.circle_id = c.id
   where c.invite_code = p_invite_code and c.status = 'active' and m.status = 'invited'
   order by m.joined_at, m.id;
$$;

-- ---------------------------------------------------------------------------
-- Join: either as a new reader, or by taking an invited place.
-- ---------------------------------------------------------------------------

drop function if exists public.join_circle(text, text);

create or replace function public.join_circle(p_invite_code text, p_display_name text, p_place uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare c circles; m circle_members;
begin
  if auth.uid() is null then raise exception 'SESSION_EXPIRED'; end if;
  select * into c from circles where invite_code = p_invite_code and status <> 'archived';
  if not found then raise exception 'INVALID_INVITE_CODE'; end if;
  select * into m from circle_members where circle_id = c.id and user_id = auth.uid();
  if found then
    if m.status = 'removed' then raise exception 'INVALID_PERMISSION'; end if;
    return m.id;
  end if;

  if p_place is not null then
    update circle_members
       set user_id = auth.uid(), status = 'active', joined_at = now(), last_active_at = now()
     where id = p_place and circle_id = c.id and status = 'invited'
     returning * into m;
    if not found then raise exception 'PLACE_TAKEN'; end if;
  else
    insert into circle_members (circle_id, user_id, display_name)
    values (c.id, auth.uid(), btrim(p_display_name)) returning * into m;
  end if;

  insert into circle_activities (circle_id, actor_id, activity_type) values (c.id, m.id, 'participant_joined');
  return m.id;
end $$;

-- ---------------------------------------------------------------------------
-- After the deadline, share out the juz of anyone who hasn't joined.
-- Any member may call it; it does nothing before the deadline. Juz go one at a
-- time to whichever active reader currently has the fewest unfinished juz.
-- ---------------------------------------------------------------------------

create or replace function public.share_out_unjoined(p_circle uuid)
returns int language plpgsql security definer set search_path = public as $$
declare c circles; me circle_members; late circle_members; a record; target uuid; moved int := 0; theirs smallint[];
begin
  me := public._active_member(p_circle);
  select * into c from circles where id = p_circle for no key update;
  if c.status <> 'active' or c.join_deadline is null or c.join_deadline > now() then return 0; end if;
  if not exists (select 1 from circle_members where circle_id = p_circle and status = 'active') then return 0; end if;

  for late in select * from circle_members where circle_id = p_circle and status = 'invited' order by joined_at loop
    theirs := '{}';
    for a in select * from juz_assignments where circle_id = p_circle and participant_id = late.id and status = 'in_progress'
             order by juz_number for update loop
      select m.id into target
        from circle_members m
        left join juz_assignments j on j.participant_id = m.id and j.status = 'in_progress'
       where m.circle_id = p_circle and m.status = 'active'
       group by m.id, m.joined_at
       order by count(j.id), m.joined_at
       limit 1;
      update juz_assignments set participant_id = target, claimed_at = now(), updated_at = now() where id = a.id;
      theirs := theirs || a.juz_number;
      moved := moved + 1;
    end loop;
    if cardinality(theirs) > 0 then
      insert into circle_activities (circle_id, actor_id, activity_type, juz_number, metadata)
      values (p_circle, null, 'juz_shared_out', theirs[1],
              jsonb_build_object('member_name', late.display_name, 'juz', to_jsonb(theirs)));
    end if;
  end loop;
  return moved;
end $$;

-- Invited people still show in the preview count as "invited", not as readers.
create or replace function public.circle_preview(p_invite_code text)
returns table (
  circle_id uuid, name text, description text, organiser_name text,
  target_date date, target_label text, status text,
  participants int, completed int, in_progress int, available int, is_member boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.description,
         (select display_name from circle_members where circle_id = c.id and role = 'organiser' and status = 'active' order by joined_at limit 1),
         c.target_date, c.target_label, c.status,
         (select count(*)::int from circle_members where circle_id = c.id and status in ('active', 'invited')),
         (select count(*)::int from juz_assignments where circle_id = c.id and status = 'completed'),
         (select count(*)::int from juz_assignments where circle_id = c.id and status = 'in_progress'),
         (select count(*)::int from juz_assignments where circle_id = c.id and status = 'available'),
         public.is_circle_member(c.id)
    from circles c
   where c.invite_code = p_invite_code and c.status <> 'archived';
$$;

revoke execute on function public.create_circle(text, text, text, date, text, text[], boolean, int) from public, anon;
revoke execute on function public.join_circle(text, text, uuid) from public, anon;
revoke execute on function public.share_out_unjoined(uuid) from public, anon;
revoke execute on function public.circle_open_places(text) from public;
grant execute on function public.create_circle(text, text, text, date, text, text[], boolean, int) to authenticated;
grant execute on function public.join_circle(text, text, uuid) to authenticated;
grant execute on function public.share_out_unjoined(uuid) to authenticated;
grant execute on function public.circle_open_places(text) to anon, authenticated;
