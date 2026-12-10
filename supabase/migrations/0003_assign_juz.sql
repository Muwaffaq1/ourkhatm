-- Organisers can hand a juz to a reader: an open juz, or one someone else is reading.
-- Completed juz stay with whoever finished them.

alter table public.circle_activities drop constraint if exists circle_activities_activity_type_check;
alter table public.circle_activities add constraint circle_activities_activity_type_check check (activity_type in (
  'circle_created', 'participant_joined', 'juz_claimed', 'juz_completed', 'juz_uncompleted',
  'juz_released', 'juz_reassigned', 'juz_assigned', 'circle_completed', 'circle_reopened'));

create or replace function public.assign_juz(p_circle uuid, p_juz smallint, p_member uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members; target circle_members; a juz_assignments; c_status text;
begin
  me := public._active_member(p_circle);
  if me.role <> 'organiser' then raise exception 'INVALID_PERMISSION'; end if;
  select status into c_status from circles where id = p_circle;
  if c_status <> 'active' then raise exception 'CIRCLE_COMPLETED'; end if;

  select * into target from circle_members where id = p_member and circle_id = p_circle and status = 'active';
  if not found then raise exception 'MEMBER_NOT_FOUND'; end if;

  select * into a from juz_assignments where circle_id = p_circle and juz_number = p_juz for update;
  if not found then raise exception 'JUZ_NOT_FOUND'; end if;
  if a.status = 'completed' then raise exception 'JUZ_ALREADY_COMPLETED'; end if;
  if a.participant_id = p_member then return; end if; -- already theirs

  update juz_assignments
     set status = 'in_progress', participant_id = p_member, claimed_at = now(), completed_at = null, updated_at = now()
   where id = a.id;
  insert into circle_activities (circle_id, actor_id, activity_type, juz_number, metadata)
  values (p_circle, me.id, 'juz_assigned', p_juz,
          jsonb_build_object('assignee_id', p_member, 'previous_participant_id', a.participant_id));
end $$;

revoke execute on function public.assign_juz(uuid, smallint, uuid) from public, anon;
grant execute on function public.assign_juz(uuid, smallint, uuid) to authenticated;
