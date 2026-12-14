-- Optional Bit / PayBox number and cash on tutor_private.

alter table public.tutor_private
  add column if not exists payment_phone text,
  add column if not exists accepts_bit boolean not null default false,
  add column if not exists accepts_paybox boolean not null default false,
  add column if not exists accepts_cash boolean not null default false;

alter table public.tutor_private drop constraint if exists tutor_private_payment_phone_check;
alter table public.tutor_private
  add constraint tutor_private_payment_phone_check
    check (payment_phone is null or payment_phone ~ '^\+9725[0-9]{8}$');

alter table public.tutor_private drop constraint if exists tutor_private_bit_paybox_needs_phone;
alter table public.tutor_private
  add constraint tutor_private_bit_paybox_needs_phone
    check (not accepts_bit and not accepts_paybox or payment_phone is not null);

revoke all on public.tutor_private from anon, authenticated;
grant select (tutor_id, payment_url, payment_phone, accepts_bit, accepts_paybox, accepts_cash)
  on public.tutor_private to authenticated;
grant insert (tutor_id, payment_url, payment_phone, accepts_bit, accepts_paybox, accepts_cash)
  on public.tutor_private to authenticated;
grant update (payment_url, payment_phone, accepts_bit, accepts_paybox, accepts_cash)
  on public.tutor_private to authenticated;
