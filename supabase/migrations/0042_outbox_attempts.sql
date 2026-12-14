-- Outbox rows drained by send-tutor-notices: cap SMTP retries (contact_messages already has attempts).
-- failed = attempts >= 8 and sent_at is null

alter table public.tutor_cancel_emails
  add column if not exists attempts int not null default 0;

alter table public.tutor_alert_emails
  add column if not exists attempts int not null default 0;

alter table public.tutor_booking_emails
  add column if not exists attempts int not null default 0;

alter table public.tutor_approval_emails
  add column if not exists attempts int not null default 0;

alter table public.admin_tutor_notice_emails
  add column if not exists attempts int not null default 0;

alter table public.family_booking_emails
  add column if not exists attempts int not null default 0;

comment on column public.tutor_cancel_emails.attempts is 'failed = attempts >= 8 and sent_at is null';
comment on column public.tutor_alert_emails.attempts is 'failed = attempts >= 8 and sent_at is null';
comment on column public.tutor_booking_emails.attempts is 'failed = attempts >= 8 and sent_at is null';
comment on column public.tutor_approval_emails.attempts is 'failed = attempts >= 8 and sent_at is null';
comment on column public.admin_tutor_notice_emails.attempts is 'failed = attempts >= 8 and sent_at is null';
comment on column public.family_booking_emails.attempts is 'failed = attempts >= 8 and sent_at is null';