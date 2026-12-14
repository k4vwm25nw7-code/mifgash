-- Web lesson reminder emails: outbox filled by cron; drained by send-tutor-notices.
--
-- Enqueue window (Asia/Jerusalem wall clock via timestamptz comparisons):
--   status = confirmed, tutor_id set, tutor not demo,
--   starts_at > now() and starts_at <= now() + interval '24 hours',
--   no outbox row yet (PK + ON CONFLICT DO NOTHING).
-- The first */15 cron tick after a lesson enters the window queues exactly one row.
-- Reminders therefore land up to ~24h before start (often ~23–24h when booked early).
-- Lessons confirmed less than ~2h before start may never be queued before they begin (accepted).
-- Disable enqueue: select cron.unschedule('enqueue-lesson-reminder-emails');

create table public.lesson_reminder_emails (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  channel text not null default 'email' check (channel in ('email')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts int not null default 0,
  primary key (booking_id, channel)
);

alter table public.lesson_reminder_emails enable row level security;
revoke all on public.lesson_reminder_emails from anon, authenticated;

comment on column public.lesson_reminder_emails.attempts is 'failed = attempts >= 8 and sent_at is null';

create or replace function public.enqueue_lesson_reminder_emails()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.lesson_reminder_emails (booking_id, channel)
  select b.id, 'email'
  from public.bookings b
  join public.tutors t on t.id = b.tutor_id
  where b.status = 'confirmed'
    and b.tutor_id is not null
    and not t.is_demo
    and b.starts_at > now()
    and b.starts_at <= now() + interval '24 hours'
  on conflict do nothing;
end;
$$;

revoke all on function public.enqueue_lesson_reminder_emails() from public, anon, authenticated;

create extension if not exists pg_cron;

select cron.unschedule(j.jobid)
from cron.job as j
where j.jobname = 'enqueue-lesson-reminder-emails';

select cron.schedule(
  'enqueue-lesson-reminder-emails',
  '*/15 * * * *',
  $$ select public.enqueue_lesson_reminder_emails(); $$
);