-- Undo a block from the same booking or review the block was made on.
-- The other person's id stays on the server. Each function deletes only the
-- caller's own user_blocks row. Existing policies, grants and functions stay.

create function public.unblock_booking_counterparty(p_booking uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_tutor uuid;
  v_booked_by uuid;
  v_profile uuid;
  v_other uuid;
begin
  if v_me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select b.tutor_id, b.booked_by, b.student_profile_id
    into v_tutor, v_booked_by, v_profile
  from public.bookings b
  where b.id = p_booking;
  if not found then
    raise exception 'not found' using errcode = '22023';
  end if;
  if v_tutor = v_me then
    v_other := v_booked_by;
  elsif v_profile is not null and public.can_access_student(v_profile) then
    v_other := v_tutor;
  else
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_other is null or v_other = v_me then
    raise exception 'no user' using errcode = '22023';
  end if;
  delete from public.user_blocks
  where blocker_id = v_me
    and blocked_id = v_other;
end;
$$;

revoke all on function public.unblock_booking_counterparty(uuid) from public, anon;
grant execute on function public.unblock_booking_counterparty(uuid) to authenticated;

create function public.unblock_review_author(p_review uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_author uuid;
begin
  if v_me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select r.student_id into v_author
  from public.reviews r
  where r.id = p_review;
  if v_author is null or v_author = v_me then
    raise exception 'no user' using errcode = '22023';
  end if;
  delete from public.user_blocks
  where blocker_id = v_me
    and blocked_id = v_author;
end;
$$;

revoke all on function public.unblock_review_author(uuid) from public, anon;
grant execute on function public.unblock_review_author(uuid) to authenticated;
