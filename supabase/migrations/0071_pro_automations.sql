-- Pro automations 14 and 15. Additive only: one default-off column, two service-only
-- outbox tables, and enqueue functions. Existing RLS policies are unchanged.
-- The review nudge (automation 13) is not part of this migration.
--
-- 14. One nudge per pending request, 24 hours before auto-decline
--     (least(created_at + 48 hours, starts_at)). Requests with less than 24 hours
--     between creation and that deadline are skipped: the new-booking mail already
--     went out. Demo tutors are skipped. Disable:
--     select cron.unschedule('enqueue-pending-request-nudges');
--
-- 15. Weekly digest for pros who set tutors.weekly_digest_opt_in (default false).
--     One row per pro per Israel week, queued on Sunday from 08:00 Asia/Jerusalem
--     (the cron covers both winter and summer offsets; the clock check is in SQL).
--     Disable: select cron.unschedule('enqueue-weekly-digest-emails');
--
-- Delivery stays on send-tutor-notices: email, or WhatsApp when that flag, a
-- verified phone, the profile opt-in and a Content SID are all set. Push is
-- unchanged (lesson reminders only, behind its own flag).

alter table public.tutors
  add column weekly_digest_opt_in boolean not null default false;

comment on column public.tutors.weekly_digest_opt_in is
  'When true, one Sunday email lists the coming week''s lessons and open hours. Default off.';

grant select (weekly_digest_opt_in) on public.tutors to authenticated;
grant update (weekly_digest_opt_in) on public.tutors to authenticated;

create table public.tutor_pending_nudge_emails (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  channel text not null default 'email' check (channel in ('email')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts int not null default 0,
  primary key (booking_id, channel)
);

alter table public.tutor_pending_nudge_emails enable row level security;
revoke all on public.tutor_pending_nudge_emails from anon, authenticated;

comment on column public.tutor_pending_nudge_emails.attempts is
  'failed = attempts >= 8 and sent_at is null';

create table public.tutor_weekly_digest_emails (
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  week_start date not null,
  channel text not null default 'email' check (channel in ('email')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts int not null default 0,
  primary key (tutor_id, week_start, channel)
);

alter table public.tutor_weekly_digest_emails enable row level security;
revoke all on public.tutor_weekly_digest_emails from anon, authenticated;

comment on column public.tutor_weekly_digest_emails.attempts is
  'failed = attempts >= 8 and sent_at is null';
comment on column public.tutor_weekly_digest_emails.week_start is
  'Israel Sunday the digest describes (that day through the following Saturday).';

create index bookings_pending_nudge_idx
  on public.bookings (created_at)
  where status = 'pending' and tutor_id is not null;

-- Pending requests whose auto-decline is 24 hours away or closer, and not yet due.
create function public.pending_nudge_candidates(p_now timestamptz)
returns table (booking_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id
  from public.bookings as b
  inner join public.tutors as t on t.id = b.tutor_id and t.is_demo is false
  where b.status = 'pending'
    and b.tutor_id is not null
    and b.starts_at >= b.created_at + interval '24 hours'
    and p_now >= least(b.created_at + interval '48 hours', b.starts_at) - interval '24 hours'
    and p_now < least(b.created_at + interval '48 hours', b.starts_at);
$$;

revoke all on function public.pending_nudge_candidates(timestamptz) from public, anon, authenticated;

create function public.enqueue_pending_request_nudges()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted integer;
begin
  insert into public.tutor_pending_nudge_emails (booking_id, channel)
  select c.booking_id, 'email'
  from public.pending_nudge_candidates(now()) as c
  on conflict do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

revoke all on function public.enqueue_pending_request_nudges() from public, anon, authenticated;

-- True on Sunday from 08:00 Asia/Jerusalem until midnight, winter and summer.
create function public.weekly_digest_due(p_now timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select extract(dow from (p_now at time zone 'Asia/Jerusalem')) = 0
    and (p_now at time zone 'Asia/Jerusalem')::time >= time '08:00';
$$;

revoke all on function public.weekly_digest_due(timestamptz) from public, anon, authenticated;

-- Inserts opted-in, non-demo pros for one Israel Sunday. p_tutor limits the
-- insert to that pro (still subject to the opt-in and demo filters).
create function public.enqueue_weekly_digest_rows(p_tutor uuid, p_week date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted integer;
begin
  if p_week is null then
    return 0;
  end if;
  insert into public.tutor_weekly_digest_emails (tutor_id, week_start, channel)
  select t.id, p_week, 'email'
  from public.tutors as t
  where t.weekly_digest_opt_in
    and t.is_demo is false
    and (p_tutor is null or t.id = p_tutor)
  on conflict do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

revoke all on function public.enqueue_weekly_digest_rows(uuid, date) from public, anon, authenticated;

create function public.enqueue_weekly_digest_emails()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.weekly_digest_due(now()) then
    return 0;
  end if;
  return public.enqueue_weekly_digest_rows(
    null,
    (now() at time zone 'Asia/Jerusalem')::date
  );
end;
$$;

revoke all on function public.enqueue_weekly_digest_emails() from public, anon, authenticated;

insert into public.whatsapp_templates (key, body) values
  ('tutor_pending_nudge', $wa$יש לך בקשה שמחכה לאישור {{1}}, בתאריך {{2}} בשעה {{3}}. יש לאשר או לדחות בלוח הניהול.$wa$),
  ('tutor_weekly_digest', $wa$הסיכום השבועי שלך מוכן. {{1}} הפרטים בלוח הניהול.$wa$);

create extension if not exists pg_cron;

select cron.unschedule(j.jobid)
from cron.job as j
where j.jobname = 'enqueue-pending-request-nudges';

select cron.schedule(
  'enqueue-pending-request-nudges',
  '*/15 * * * *',
  $$select public.enqueue_pending_request_nudges();$$
);

select cron.unschedule(j.jobid)
from cron.job as j
where j.jobname = 'enqueue-weekly-digest-emails';

select cron.schedule(
  'enqueue-weekly-digest-emails',
  '15 5-21 * * 0',
  $$select public.enqueue_weekly_digest_emails();$$
);
