-- New-booking tutor emails: outbox filled on booking insert; drained by send-tutor-notices.

create table public.tutor_booking_emails (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  channel text not null default 'email' check (channel in ('email')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  primary key (booking_id, channel)
);

alter table public.tutor_booking_emails enable row level security;
revoke all on public.tutor_booking_emails from anon, authenticated;

create or replace function public.bookings_enqueue_tutor_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tutor_id is not null and new.status in ('pending', 'confirmed') then
    insert into public.tutor_booking_emails (booking_id, channel)
    values (new.id, 'email')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.bookings_enqueue_tutor_email() from public, anon, authenticated;

create trigger bookings_enqueue_tutor_email
  after insert on public.bookings
  for each row execute function public.bookings_enqueue_tutor_email();