-- Optional extension for personal points. Run once after Ordo v1.
begin;
create or replace function ordo_private.task_points()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='completed' then
    insert into public.points_history(user_id,points,source_type,event_key,description)
    values(new.user_id,10,'task','task:'||new.id::text,left(new.title,100))
    on conflict (user_id,event_key) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function ordo_private.task_points() from public,anon,authenticated;
drop trigger if exists ordo_task_points on public.tasks;
create trigger ordo_task_points after insert or update of status on public.tasks
for each row execute function ordo_private.task_points();

create or replace function public.ordo_redeem(p_reward uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  cost integer;
  rid uuid;
begin
  if uid is null then raise exception 'LOGIN_REQUIRED'; end if;
  perform 1 from public.profiles where user_id=uid for update;
  if not found then raise exception 'PROFILE_REQUIRED'; end if;
  select points_required into cost from public.rewards
    where user_id=uid and id=p_reward and is_active for update;
  if not found then raise exception 'UNAVAILABLE'; end if;
  if cost > (select coalesce(sum(points),0) from public.points_history where user_id=uid)
    then raise exception 'LOW_BALANCE'; end if;
  insert into public.reward_redemptions(user_id,reward_id,points_spent)
    values(uid,p_reward,cost) returning id into rid;
  if cost>0 then
    insert into public.points_history(user_id,points,source_type,event_key)
    values(uid,-cost,'reward','redeem:'||rid::text);
  end if;
  update public.rewards set is_active=false where user_id=uid and id=p_reward;
end;
$$;
revoke all on function public.ordo_redeem(uuid) from public,anon;
grant execute on function public.ordo_redeem(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
