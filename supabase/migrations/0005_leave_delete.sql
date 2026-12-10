-- Leaving and deleting circles.
-- A reader can leave: their unfinished juz go back to open, the juz they finished
-- stay credited to them, and they can come back later through the same link.
-- The organiser can delete the circle: everything in it goes with it (cascade).

alter table public.circle_activities drop constraint if exists circle_activities_activity_type_check;
alter table public.circle_activities add constraint circle_activities_activity_type_check check (activity_type in (
  'circle_created', 'participant_joined', 'participant_left', 'juz_claimed', 'juz_completed', 'juz_uncompleted',
  'juz_released', 'juz_reassigned', 'juz_assigned', 'juz_shared_out', 'circle_completed', 'circle_reopened'));

create or replace function public.leave_circle(p_circle uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members;
begin
  me := public._active_member(p_circle);
  -- The organiser looks after the circle; they delete it rather than leave it.
  if me.role = 'organiser' then raise exception 'ORGANISER_CANNOT_LEAVE'; end if;
  update juz_assignments
     set status = 'available', participant_id = null, claimed_at = null, updated_at = now()
   where circle_id = p_circle and participant_id = me.id and status = 'in_progress';
  update circle_members set status = 'removed', last_active_at = now() where id = me.id;
  insert into circle_activities (circle_id, actor_id, activity_type, metadata)
  values (p_circle, me.id, 'participant_left', jsonb_build_object('member_name', me.display_name));
end $$;

create or replace function public.delete_circle(p_circle uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me circle_members;
begin
  me := public._active_member(p_circle);
  if me.role <> 'organiser' then raise exception 'INVALID_PERMISSION'; end if;
  delete from circles where id = p_circle;
end $$;

-- Someone who left can come back through the link.
create or replace function public.join_circle(p_invite_code text, p_display_name text, p_place uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare c circles; m circle_members;
begin
  if auth.uid() is null then raise exception 'SESSION_EXPIRED'; end if;
  select * into c from circles where invite_code = p_invite_code and status <> 'archived';
  if not found then raise exception 'INVALID_INVITE_CODE'; end if;
  select * into m from circle_members where circle_id = c.id and user_id = auth.uid();
  if found then
    if m.status = 'removed' then
      update circle_members
         set status = 'active', display_name = coalesce(nullif(btrim(p_display_name), ''), display_name),
             joined_at = now(), last_active_at = now()
       where id = m.id returning * into m;
      insert into circle_activities (circle_id, actor_id, activity_type) values (c.id, m.id, 'participant_joined');
    end if;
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

revoke execute on function public.leave_circle(uuid) from public, anon;
revoke execute on function public.delete_circle(uuid) from public, anon;
grant execute on function public.leave_circle(uuid) to authenticated;
grant execute on function public.delete_circle(uuid) to authenticated;
