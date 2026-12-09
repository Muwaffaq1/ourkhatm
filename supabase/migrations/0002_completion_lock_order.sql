-- Fix: concurrent completions deadlocked. Each call took a KEY SHARE lock on the
-- circle (foreign-key check from the activity insert) and later asked for FOR UPDATE
-- on the same row, so two callers waited on each other.
-- Now the circle row is locked first with FOR NO KEY UPDATE, which serialises
-- completers per circle and does not conflict with foreign-key share locks.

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

create or replace function public.uncomplete_juz(p_circle uuid, p_juz smallint)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members; c_status text;
begin
  select status into c_status from circles where id = p_circle for no key update;
  me := public._active_member(p_circle);
  if c_status <> 'active' then raise exception 'CIRCLE_COMPLETED'; end if;
  update juz_assignments set status = 'in_progress', completed_at = null, updated_at = now()
   where circle_id = p_circle and juz_number = p_juz and status = 'completed' and participant_id = me.id;
  if not found then raise exception 'NOT_ASSIGNMENT_OWNER'; end if;
  insert into circle_activities (circle_id, actor_id, activity_type, juz_number)
  values (p_circle, me.id, 'juz_uncompleted', p_juz);
end $$;
