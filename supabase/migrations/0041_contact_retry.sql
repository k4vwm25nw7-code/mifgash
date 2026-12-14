-- Unsent /contact mail is retried by send-tutor-notices (claimed_at, attempts).

alter table public.contact_messages
  add column if not exists claimed_at timestamptz,
  add column if not exists attempts int not null default 0;

create index if not exists contact_messages_unsent_created_at
  on public.contact_messages (created_at)
  where sent_at is null;