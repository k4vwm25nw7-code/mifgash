-- Link rescheduled bookings to their replacement; notify families when a tutor
-- reschedules or deletes their account.

alter table public.bookings
  add column rescheduled_to uuid references public.bookings (id) on delete set null;

grant select (rescheduled_to) on public.bookings to authenticated;

alter table public.bookings drop constraint if exists bookings_cancel_reason_check;
alter table public.bookings
  add constraint bookings_cancel_reason_check
    check (cancel_reason in (
      'student_account_deleted',
      'student_cancelled',
      'tutor_cancelled',
      'rescheduled',
      'tutor_account_deleted'
    ));

alter table public.family_booking_emails drop constraint if exists family_booking_emails_kind_check;
alter table public.family_booking_emails
  add constraint family_booking_emails_kind_check
    check (kind in (
      'confirmed',
      'declined',
      'tutor_cancelled',
      'tutor_rescheduled',
      'tutor_account_deleted'
    ));

create or replace function public.reschedule_booking(p_booking uuid, p_starts_at timestamptz)
returns table (booking_id uuid, booking_status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_is_tutor_or_admin boolean;
  v_new_id uuid;
  v_new_status text;
begin
  perform 1 from public.tutors t
  where t.id = (select b.tutor_id from public.bookings b where b.id = p_booking)
  for no key update;
  perform public._set_booking_status(p_booking, 'cancelled', false);
  select * into v_booking from public.bookings where id = p_booking;
  if v_booking.starts_at = p_starts_at then
    raise exception 'the lesson is already at this time' using errcode = '22023';
  end if;
  if v_booking.lesson_type_id is null then
    raise exception 'the lesson type no longer exists' using errcode = '22023';
  end if;
  v_is_tutor_or_admin := v_booking.tutor_id = (select auth.uid()) or public.is_admin();

  select cb.booking_id, cb.booking_status into v_new_id, v_new_status
  from public.create_booking(
    v_booking.student_profile_id,
    v_booking.booked_by,
    v_booking.lesson_type_id,
    p_starts_at,
    v_booking.note,
    v_is_tutor_or_admin
  ) cb;

  update public.bookings set rescheduled_to = v_new_id where id = p_booking;

  if v_is_tutor_or_admin then
    insert into public.family_booking_emails (booking_id, kind, channel)
    values (p_booking, 'tutor_rescheduled', 'email')
    on conflict do nothing;
  end if;

  return query select v_new_id, v_new_status;
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_family uuid;
  v_profiles uuid[];
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if exists (select 1 from public.tutors t where t.id = v_uid) then
    perform 1 from public.tutors t where t.id = v_uid for no key update;
    with cancelled as (
      update public.bookings b
      set status = 'cancelled',
          cancel_reason = case when b.cancel_reason is null then 'tutor_account_deleted' else b.cancel_reason end
      where b.tutor_id = v_uid
        and b.status in ('pending', 'confirmed')
        and b.starts_at > now()
      returning b.id
    )
    insert into public.family_booking_emails (booking_id, kind, channel)
    select c.id, 'tutor_account_deleted', 'email' from cancelled c
    on conflict do nothing;
  end if;

  select m.family_id into v_family
  from public.family_members m
  where m.user_id = v_uid;

  if v_family is not null then
    perform 1 from public.families f where f.id = v_family for update;

    if exists (
      select 1 from public.family_members m
      where m.family_id = v_family and m.user_id <> v_uid
    ) then
      if not exists (
        select 1 from public.family_members m
        where m.family_id = v_family and m.user_id <> v_uid and m.role = 'parent'
      ) then
        update public.family_members
        set role = 'parent', student_profile_id = null
        where family_id = v_family and user_id <> v_uid;
      end if;

      update public.bookings b
      set booked_by_name = ''
      where b.booked_by = v_uid;
    else
      perform 1
      from public.student_profiles sp
      where sp.family_id = v_family
      for update;

      select array_agg(sp.id) into v_profiles
      from public.student_profiles sp
      where sp.family_id = v_family;

      with cancelled as (
        update public.bookings b
        set status = 'cancelled', cancel_reason = 'student_account_deleted'
        where b.student_profile_id = any (v_profiles)
          and b.status in ('pending', 'confirmed')
          and b.starts_at > now()
        returning b.id, b.tutor_id
      )
      insert into public.tutor_cancel_emails (booking_id, channel)
      select c.id, 'email' from cancelled c where c.tutor_id is not null
      on conflict do nothing;

      update public.bookings b
      set student_name = 'ללא שם',
          booked_by_name = '',
          note = ''
      where b.student_profile_id = any (v_profiles);
    end if;
  end if;

  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.reschedule_booking(uuid, timestamptz) from public, anon;
grant execute on function public.reschedule_booking(uuid, timestamptz) to authenticated;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;