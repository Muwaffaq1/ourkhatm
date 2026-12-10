-- Handing a circle over.
-- The organiser picks another reader who has joined; that reader becomes the
-- organiser, and the old organiser becomes a reader and, by default, leaves
-- (their unfinished juz go back to open, finished juz stay counted).

alter table public.circle_activities drop constraint if exists circle_activities_activity_type_check;
alter table public.circle_activities add constraint circle_activities_activity_type_check check (activity_type in (
  'circle_created', 'participant_joined', 'participant_left', 'organiser_changed', 'juz_claimed', 'juz_completed',
  'juz_uncompleted', 'juz_released', 'juz_reassigned', 'juz_assigned', 'juz_shared_out', 'circle_completed', 'circle_reopened'));

create or replace function public.hand_over_circle(p_circle uuid, p_member uuid, p_leave boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members; heir circle_members;
begin
  me := public._active_member(p_circle);
  if me.role <> 'organiser' then raise exception 'INVALID_PERMISSION'; end if;
  if p_member = me.id then raise exception 'MEMBER_NOT_FOUND'; end if;
  update circle_members set role = 'organiser'
   where id = p_member and circle_id = p_circle and status = 'active'
   returning * into heir;
  if not found then raise exception 'MEMBER_NOT_FOUND'; end if;
  update circle_members set role = 'participant' where id = me.id;
  insert into circle_activities (circle_id, actor_id, activity_type, metadata)
  values (p_circle, me.id, 'organiser_changed',
          jsonb_build_object('member_name', me.display_name, 'heir_id', heir.id, 'heir_name', heir.display_name));

  if p_leave then
    update juz_assignments
       set status = 'available', participant_id = null, claimed_at = null, updated_at = now()
     where circle_id = p_circle and participant_id = me.id and status = 'in_progress';
    update circle_members set status = 'removed', last_active_at = now() where id = me.id;
    insert into circle_activities (circle_id, actor_id, activity_type, metadata)
    values (p_circle, me.id, 'participant_left', jsonb_build_object('member_name', me.display_name));
  end if;
end $$;

revoke execute on function public.hand_over_circle(uuid, uuid, boolean) from public, anon;
grant execute on function public.hand_over_circle(uuid, uuid, boolean) to authenticated;
