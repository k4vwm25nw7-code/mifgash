-- Optional reason a tutor gives when declining a pending booking request.
-- Additive: a new nullable column, a check, a select grant (row access stays
-- with bookings_select_party_or_admin: the family, the tutor and admins) and a
-- new RPC. set_booking_status, _set_booking_status and every policy are unchanged;
-- authenticated still has no update grant on bookings.

alter table public.bookings add column decline_reason text;

alter table public.bookings
  add constraint bookings_decline_reason_check
  check (
    decline_reason is null
    or (status = 'declined' and char_length(decline_reason) between 1 and 500)
  );

grant select (decline_reason) on public.bookings to authenticated;

-- The booking's own tutor declines a pending request, optionally with a reason.
-- The status change and the family notice go through _set_booking_status, so
-- this is the same decline as set_booking_status(id, 'declined') plus the note.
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

revoke all on function public.decline_booking(uuid, text) from public, anon;
grant execute on function public.decline_booking(uuid, text) to authenticated;
