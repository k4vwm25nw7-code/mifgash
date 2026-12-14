-- Admin email when a new tutor profile is created (pending approval). Outbox is
-- drained by send-tutor-notices to the CONTACT_TO function secret.

create table public.admin_tutor_notice_emails (
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  channel text not null default 'email' check (channel in ('email')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  primary key (tutor_id, channel)
);

alter table public.admin_tutor_notice_emails enable row level security;
revoke all on public.admin_tutor_notice_emails from anon, authenticated;

create or replace function public.tutors_enqueue_admin_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_demo or new.is_test then
    return new;
  end if;
  insert into public.admin_tutor_notice_emails (tutor_id, channel)
  values (new.id, 'email')
  on conflict do nothing;
  return new;
end;
$$;

revoke all on function public.tutors_enqueue_admin_notice() from public, anon, authenticated;

create trigger tutors_enqueue_admin_notice
  after insert on public.tutors
  for each row execute function public.tutors_enqueue_admin_notice();