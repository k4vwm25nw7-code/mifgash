-- 0084 was recorded on the live project from an earlier copy of decline_booking
-- that trimmed spaces only. The file on main also strips tabs and newlines.
-- Replace the function so a blank or newline-only reason is stored as null.
-- Grants, the column, the check and every policy stay as they are.

create or replace function public.decline_booking(p_booking uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := nullif(btrim(coalesce(p_reason, ''), E' \t\n\r'), '');
  v_tutor uuid;
begin
  if v_reason is not null and char_length(v_reason) > 500 then
    raise exception 'decline reason too long' using errcode = '22023';
  end if;
  select b.tutor_id into v_tutor from public.bookings b where b.id = p_booking for update;
  if not found or v_tutor is distinct from v_uid then
    raise exception 'booking not found' using errcode = 'P0002';
  end if;
  perform public._set_booking_status(p_booking, 'declined', true);
  if v_reason is not null then
    update public.bookings set decline_reason = v_reason where id = p_booking;
  end if;
end;
$$;
