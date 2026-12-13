-- Only a parent login may remove another login of its own family. A child
-- could otherwise remove the only parent, be promoted and see its siblings'
-- profiles. Children can still leave with leave_family().
create or replace function public.remove_family_member(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_family uuid := public.my_family_id();
begin
  if v_uid is null or v_family is null then
    raise exception 'not a family member' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.family_members m
    where m.user_id = v_uid and m.family_id = v_family and m.role = 'parent'
  ) then
    raise exception 'only a parent can remove a login' using errcode = '42501';
  end if;
  if not exists (select 1 from public.family_members m where m.user_id = p_user and m.family_id = v_family) then
    raise exception 'member not found' using errcode = 'P0002';
  end if;
  perform public.detach_member(p_user, v_family, v_uid);
end;
$$;

revoke all on function public.remove_family_member(uuid) from public, anon;
grant execute on function public.remove_family_member(uuid) to authenticated;
