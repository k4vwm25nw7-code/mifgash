-- Direct Google Calendar sync for pros. Additive only: a service-only token
-- table, a one-time OAuth nonce table, one nullable booking column, and a
-- status RPC that returns the connection email (never the tokens). Existing
-- policies, grants, and functions are unchanged. Clients have no grant on the
-- token tables or on bookings.google_calendar_event_id.

create table public.tutor_google_calendar_tokens (
  tutor_id uuid primary key references public.tutors (id) on delete cascade,
  refresh_token text not null check (char_length(refresh_token) between 1 and 4096),
  access_token text check (access_token is null or char_length(access_token) between 1 and 4096),
  access_token_expires_at timestamptz,
  calendar_id text not null default 'primary' check (
    char_length(calendar_id) between 1 and 256 and position('/' in calendar_id) = 0
  ),
  google_email text check (
    google_email is null or (
      char_length(google_email) <= 254
      and google_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    )
  ),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tutor_google_calendar_tokens enable row level security;
revoke all on public.tutor_google_calendar_tokens from public, anon, authenticated;

comment on table public.tutor_google_calendar_tokens is
  'Google Calendar refresh tokens. service_role only; clients read status through my_google_calendar_status().';

create table public.tutor_google_oauth_states (
  nonce text primary key check (char_length(nonce) between 16 and 128 and nonce ~ '^[A-Za-z0-9_-]+$'),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.tutor_google_oauth_states enable row level security;
revoke all on public.tutor_google_oauth_states from public, anon, authenticated;

comment on table public.tutor_google_oauth_states is
  'One-time OAuth nonces. service_role only. A callback deletes the row it uses.';

alter table public.bookings
  add column google_calendar_event_id text check (
    google_calendar_event_id is null
    or (
      char_length(google_calendar_event_id) between 1 and 1024
      and google_calendar_event_id ~ '^[A-Za-z0-9_-]+$'
    )
  );

comment on column public.bookings.google_calendar_event_id is
  'Google Calendar event id written by the sync function. Not granted to clients.';

-- One row for the signed-in tutor: connected, the Google email, and when it
-- was connected. Tokens stay in the table the caller cannot read.
create function public.my_google_calendar_status()
returns table (connected boolean, google_email text, connected_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.tutor_id is not null,
    t.google_email,
    t.connected_at
  from (select auth.uid() as uid) as me
  left join public.tutor_google_calendar_tokens as t
    on t.tutor_id = me.uid
  where me.uid is not null
    and exists (select 1 from public.tutors as tutor where tutor.id = me.uid);
$$;

revoke all on function public.my_google_calendar_status() from public, anon;
grant execute on function public.my_google_calendar_status() to authenticated;

comment on function public.my_google_calendar_status() is
  'The signed-in tutor''s Google Calendar connection, without tokens.';
