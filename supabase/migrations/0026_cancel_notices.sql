-- Student/parent cancellation tutor emails: extend cancel_reason, channel-ready
-- outbox, and queue notices from set_booking_status. Admin cancel is tutor-side
-- (no queue). reschedule_booking cancels via internal _set_booking_status with
-- p_queue_notice false so it never sets cancel_reason or queues.

alter table public.bookings drop constraint if exists bookings_cancel_reason_check;
alter table public.bookings
  add constraint bookings_cancel_reason_check
    check (cancel_reason in ('student_account_deleted', 'student_cancelled'));

alter table public.tutor_cancel_emails
  add column if not exists channel text not null default 'email'
    check (channel in ('email'));

alter table public.tutor_cancel_emails drop constraint tutor_cancel_emails_pkey;
alter table public.tutor_cancel_emails
  add primary key (booking_id, channel);

-- Internal: p_queue_notice is false when reschedule_booking cancels the old row.
create or replace function public._set_booking_status(p_booking uuid, p_status text, p_queue_notice boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_booking public.bookings;
  v_is_tutor_or_admin boolean;
begin
  select * into v_booking from public.bookings where id = p_booking for update;
  if not found
     or not (public.can_access_student(v_booking.student_profile_id)
             or v_booking.tutor_id = v_uid
             or public.is_admin()) then
    raise exception 'booking not found' using errcode = 'P0002';
  end if;
  v_is_tutor_or_admin := v_booking.tutor_id = v_uid or public.is_admin();

  if p_status in ('confirmed', 'declined') then
    if not v_is_tutor_or_admin then
      raise exception 'only the tutor or an admin can confirm or decline' using errcode = '42501';
    end if;
    if v_booking.status <> 'pending' then
      raise exception 'invalid booking status transition % -> %', v_booking.status, p_status
        using errcode = '22023';
    end if;
    update public.bookings set status = p_status where id = p_booking;
  elsif p_status = 'cancelled' then
    if v_booking.status not in ('pending', 'confirmed') then
      raise exception 'invalid booking status transition % -> %', v_booking.status, p_status
        using errcode = '22023';
    end if;
    if not v_is_tutor_or_admin
       and now() >= v_booking.starts_at - make_interval(hours => v_booking.cancel_window_hours) then
      raise exception 'too late to cancel: inside the cancellation window' using errcode = '42501';
    end if;
    if v_is_tutor_or_admin then
      update public.bookings set status = 'cancelled', cancel_reason = null where id = p_booking;
    elsif p_queue_notice then
      update public.bookings set status = 'cancelled', cancel_reason = 'student_cancelled' where id = p_booking;
      if v_booking.starts_at > now() and v_booking.tutor_id is not null then
        insert into public.tutor_cancel_emails (booking_id, channel)
        values (p_booking, 'email')
        on conflict do nothing;
      end if;
    else
      update public.bookings set status = 'cancelled', cancel_reason = null where id = p_booking;
    end if;
  else
    raise exception 'invalid booking status %', p_status using errcode = '22023';
  end if;
end;
$$;

create or replace function public.set_booking_status(p_booking uuid, p_status text)
returns void
language sql
security definer
set search_path = ''
as $$
  select public._set_booking_status(p_booking, p_status, true);
$$;

create or replace function public.reschedule_booking(p_booking uuid, p_starts_at timestamptz)
returns table (booking_id uuid, booking_status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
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
  return query
    select * from public.create_booking(
      v_booking.student_profile_id,
      v_booking.booked_by,
      v_booking.lesson_type_id,
      p_starts_at,
      v_booking.note,
      v_booking.tutor_id = (select auth.uid()) or public.is_admin()
    );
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
    update public.bookings b
    set status = 'cancelled'
    where b.tutor_id = v_uid
      and b.status in ('pending', 'confirmed')
      and b.starts_at > now();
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
      set student_name = 'תלמיד/ה',
          booked_by_name = '',
          note = ''
      where b.student_profile_id = any (v_profiles);
    end if;
  end if;

  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public._set_booking_status(uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.set_booking_status(uuid, text) from public, anon;
revoke all on function public.reschedule_booking(uuid, timestamptz) from public, anon;
grant execute on function public.set_booking_status(uuid, text) to authenticated;
grant execute on function public.reschedule_booking(uuid, timestamptz) to authenticated;