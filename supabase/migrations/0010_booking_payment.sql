-- Manual payment status per booking. The tutor marks a confirmed lesson as
-- paid via Bit or PayBox (or unpaid again); both parties can read it.
-- Additive only: one nullable column, a select grant on that column, and a
-- security definer RPC as its only writer (authenticated has no update grant
-- on bookings).

alter table public.bookings
  add column paid_via text,
  add constraint bookings_paid_via_check check (paid_via in ('bit', 'paybox'));

grant select (paid_via) on public.bookings to authenticated;

-- Only the booking's tutor, while holding the tutor role, and only on a
-- confirmed booking. Strangers (students included) get 'booking not found'.
-- Locks the booking row only, so the tutor -> lesson type -> booking lock
-- order is kept.
create function public.set_booking_paid(p_booking uuid, p_paid_via text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_booking public.bookings;
begin
  if p_paid_via is not null and p_paid_via not in ('bit', 'paybox') then
    raise exception 'invalid payment method %', p_paid_via using errcode = '22023';
  end if;
  select * into v_booking from public.bookings where id = p_booking for update;
  if not found or v_uid is null or v_booking.tutor_id <> v_uid then
    raise exception 'booking not found' using errcode = 'P0002';
  end if;
  if not public.is_tutor() then
    raise exception 'only a tutor can mark payments' using errcode = '42501';
  end if;
  if v_booking.status <> 'confirmed' then
    raise exception 'only a confirmed booking can be marked paid' using errcode = '22023';
  end if;
  update public.bookings set paid_via = p_paid_via where id = p_booking;
end;
$$;

revoke all on function public.set_booking_paid(uuid, text) from public, anon;
grant execute on function public.set_booking_paid(uuid, text) to authenticated;
