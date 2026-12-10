-- Split a circle by hizb as well as by juz.
-- A circle is split into 30 juz (the default) or 60 hizb, chosen when it's made.
-- juz_assignments.juz_number keeps its name but now holds the part's number in the
-- circle's split: juz 1–30, or hizb 1–60 (hizb 2k-1 and 2k are the two halves of juz k).

alter table public.circles add column if not exists split_by text not null default 'juz';
alter table public.circles drop constraint if exists circles_split_by_check;
alter table public.circles add constraint circles_split_by_check check (split_by in ('juz', 'hizb'));

alter table public.juz_assignments drop constraint if exists juz_assignments_juz_number_check;
alter table public.juz_assignments add constraint juz_assignments_juz_number_check check (juz_number between 1 and 60);
alter table public.circle_activities drop constraint if exists circle_activities_juz_number_check;
alter table public.circle_activities add constraint circle_activities_juz_number_check
  check (juz_number is null or juz_number between 1 and 60);

-- How many parts a circle has: 30 juz or 60 hizb.
create or replace function public._parts(p_circle uuid)
returns int language sql stable security definer set search_path = public as $$
  select case when split_by = 'hizb' then 60 else 30 end from circles where id = p_circle;
$$;
revoke execute on function public._parts(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Claim and complete count against the circle's own number of parts.
-- ---------------------------------------------------------------------------

create or replace function public.claim_juz(p_circle uuid, p_juz smallint)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members; c_status text;
begin
  me := public._active_member(p_circle);
  if p_juz not between 1 and public._parts(p_circle) then raise exception 'JUZ_NOT_FOUND'; end if;
  select status into c_status from circles where id = p_circle;
  if c_status <> 'active' then raise exception 'CIRCLE_COMPLETED'; end if;
  update juz_assignments
     set status = 'in_progress', participant_id = me.id, claimed_at = now(), updated_at = now()
   where circle_id = p_circle and juz_number = p_juz and status = 'available';
  if not found then raise exception 'JUZ_ALREADY_CLAIMED'; end if;
  insert into circle_activities (circle_id, actor_id, activity_type, juz_number)
  values (p_circle, me.id, 'juz_claimed', p_juz);
end $$;

create or replace function public.complete_juz(p_circle uuid, p_juz smallint)
returns boolean -- true when this completion finished the khatm
language plpgsql security definer set search_path = public as $$
declare me circle_members; done int; finished boolean := false;
begin
  perform 1 from circles where id = p_circle for no key update;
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
  select count(*) into done from juz_assignments where circle_id = p_circle and status = 'completed';
  if done = public._parts(p_circle) then
    update circles set status = 'completed', completed_at = now(), updated_at = now()
     where id = p_circle and status = 'active';
    if found then
      insert into circle_activities (circle_id, actor_id, activity_type) values (p_circle, me.id, 'circle_completed');
      finished := true;
    end if;
  end if;
  return finished;
end $$;

-- ---------------------------------------------------------------------------
-- Create: choose the split, make that many parts, share them out in blocks.
-- ---------------------------------------------------------------------------

drop function if exists public.create_circle(text, text, text, date, text, text[], boolean, int);

create or replace function public.create_circle(
  p_name text, p_organiser_name text, p_description text default null,
  p_target_date date default null, p_target_label text default null,
  p_people text[] default '{}', p_include_organiser boolean default true, p_join_hours int default 48,
  p_split_by text default 'juz')
returns table (circle_id uuid, invite_code text)
language plpgsql security definer set search_path = public as $$
declare
  c_id uuid; code text; m_id uuid; readers uuid[] := '{}'; person text; pid uuid;
  people text[]; n int; base int; extra int; next_part int := 1; take int; i int;
  parts int := case when p_split_by = 'hizb' then 60 else 30 end;
begin
  if auth.uid() is null then raise exception 'SESSION_EXPIRED'; end if;
  if p_split_by not in ('juz', 'hizb') then raise exception 'INVALID_SPLIT'; end if;
  -- Clean the list: trimmed, non-empty, and few enough that everyone can have a part.
  select coalesce(array_agg(t), '{}') into people
    from (select btrim(x) t from unnest(coalesce(p_people, '{}')) x where btrim(x) <> '' limit parts - 1) s;
  if exists (select 1 from unnest(people) x where char_length(x) > 40) then raise exception 'NAME_TOO_LONG'; end if;
  if p_join_hours is not null and p_join_hours not between 1 and 720 then raise exception 'INVALID_DEADLINE'; end if;

  loop
    code := public._new_invite_code();
    exit when not exists (select 1 from circles where circles.invite_code = code);
  end loop;
  insert into circles (name, description, invite_code, created_by, target_date, target_label, join_deadline, split_by)
  values (btrim(p_name), nullif(btrim(p_description), ''), code, auth.uid(), p_target_date, p_target_label,
          case when cardinality(people) > 0 and p_join_hours is not null then now() + make_interval(hours => p_join_hours) end,
          p_split_by)
  returning id into c_id;

  insert into circle_members (circle_id, user_id, display_name, role)
  values (c_id, auth.uid(), btrim(p_organiser_name), 'organiser') returning id into m_id;
  insert into juz_assignments (circle_id, juz_number) select c_id, g from generate_series(1, parts) g;
  insert into circle_activities (circle_id, actor_id, activity_type) values (c_id, m_id, 'circle_created');

  if cardinality(people) = 0 then return query select c_id, code; return; end if;

  if p_include_organiser then readers := array[m_id]; end if;
  foreach person in array people loop
    insert into circle_members (circle_id, user_id, display_name, status)
    values (c_id, null, person, 'invited') returning id into pid;
    readers := readers || pid;
  end loop;

  -- Contiguous blocks; the first (parts mod n) readers get one extra.
  n := cardinality(readers); base := parts / n; extra := parts % n;
  for i in 1..n loop
    take := base + case when i <= extra then 1 else 0 end;
    if take > 0 then
      update juz_assignments
         set status = 'in_progress', participant_id = readers[i], claimed_at = now(), updated_at = now()
       where juz_assignments.circle_id = c_id and juz_number between next_part and next_part + take - 1;
      next_part := next_part + take;
    end if;
  end loop;

  return query select c_id, code;
end $$;

-- The join page needs the split before sign-in, so the preview carries it.
drop function if exists public.circle_preview(text);

create or replace function public.circle_preview(p_invite_code text)
returns table (
  circle_id uuid, name text, description text, organiser_name text,
  target_date date, target_label text, status text,
  participants int, completed int, in_progress int, available int, is_member boolean, split_by text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.description,
         (select display_name from circle_members where circle_id = c.id and role = 'organiser' and status = 'active' order by joined_at limit 1),
         c.target_date, c.target_label, c.status,
         (select count(*)::int from circle_members where circle_id = c.id and status in ('active', 'invited')),
         (select count(*)::int from juz_assignments where circle_id = c.id and status = 'completed'),
         (select count(*)::int from juz_assignments where circle_id = c.id and status = 'in_progress'),
         (select count(*)::int from juz_assignments where circle_id = c.id and status = 'available'),
         public.is_circle_member(c.id),
         c.split_by
    from circles c
   where c.invite_code = p_invite_code and c.status <> 'archived';
$$;

revoke execute on function public.create_circle(text, text, text, date, text, text[], boolean, int, text) from public, anon;
grant execute on function public.create_circle(text, text, text, date, text, text[], boolean, int, text) to authenticated;
grant execute on function public.circle_preview(text) to anon, authenticated;
