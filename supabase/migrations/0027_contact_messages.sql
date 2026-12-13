-- Messages from the /contact form, written and mailed only by the `contact`
-- Edge Function (service role). RLS on with no policies and no grants for
-- anon/authenticated: clients never read or write the table directly.
-- ip_hash is a salted sha256 of the sender's IP, used only for the hourly
-- rate limit.

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  category text not null check (category in ('שאלה', 'בעיה טכנית', 'מורה', 'אחר')),
  message text not null check (char_length(message) between 10 and 2000),
  reply_email text check (char_length(reply_email) <= 254 and reply_email !~ '[\r\n]'),
  user_id uuid references auth.users (id) on delete set null,
  ip_hash text not null,
  sent_at timestamptz
);

create index if not exists contact_messages_ip_hash_created_at
  on public.contact_messages (ip_hash, created_at);

alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated;
grant select, insert, update, delete on public.contact_messages to service_role;
