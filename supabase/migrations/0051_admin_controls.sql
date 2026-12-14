-- Admin lesson cancel: notify the tutor when an admin cancels (family row unchanged).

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
    if p_queue_notice and v_is_tutor_or_admin then
      insert into public.family_booking_emails (booking_id, kind, channel)
      values (p_booking, p_status, 'email')
      on conflict do nothing;
    end if;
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
      if p_queue_notice then
        update public.bookings set status = 'cancelled', cancel_reason = 'tutor_cancelled' where id = p_booking;
        insert into public.family_booking_emails (booking_id, kind, channel)
        values (p_booking, 'tutor_cancelled', 'email')
        on conflict do nothing;
        if public.is_admin()
           and v_booking.tutor_id is distinct from v_uid
           and v_booking.starts_at > now()
           and v_booking.tutor_id is not null then
          insert into public.tutor_cancel_emails (booking_id, channel)
          values (p_booking, 'email')
          on conflict do nothing;
        end if;
      else
        update public.bookings set status = 'cancelled', cancel_reason = 'rescheduled' where id = p_booking;
      end if;
    elsif p_queue_notice then
      update public.bookings set status = 'cancelled', cancel_reason = 'student_cancelled' where id = p_booking;
      if v_booking.starts_at > now() and v_booking.tutor_id is not null then
        insert into public.tutor_cancel_emails (booking_id, channel)
        values (p_booking, 'email')
        on conflict do nothing;
      end if;
    else
      update public.bookings set status = 'cancelled', cancel_reason = 'rescheduled' where id = p_booking;
    end if;
  else
    raise exception 'invalid booking status %', p_status using errcode = '22023';
  end if;
end;
$$;

revoke all on function public._set_booking_status(uuid, text, boolean) from public, anon, authenticated;