-- Google Calendar sync for students. Additive only: a service-only token table
-- keyed by login, a one-time OAuth nonce table, a service-only map from a
-- booking to each student login's event, and a status RPC that returns the
-- connection email (never the tokens). Existing tables, policies, grants and
-- functions are unchanged. Clients have no grant on the three new tables.

create table public.student_google_calendar_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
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

alter table public.student_google_calendar_tokens enable row level security;
revoke all on public.student_google_calendar_tokens from public, anon, authenticated;

comment on table public.student_google_calendar_tokens is
  'Students'' Google Calendar refresh tokens. service_role only; clients read status through my_student_google_calendar_status().';

create table public.student_google_oauth_states (
  nonce text primary key check (char_length(nonce) between 16 and 128 and nonce ~ '^[A-Za-z0-9_-]+$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.student_google_oauth_states enable row level security;
revoke all on public.student_google_oauth_states from public, anon, authenticated;

comment on table public.student_google_oauth_states is
  'One-time OAuth nonces for student connections. service_role only. A callback deletes the row it uses.';

create table public.student_google_calendar_events (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id text not null check (
    char_length(event_id) between 1 and 1024 and event_id ~ '^[A-Za-z0-9_-]+$'
  ),
  updated_at timestamptz not null default now(),
  primary key (booking_id, user_id)
);

create index student_google_calendar_events_user_idx on public.student_google_calendar_events (user_id);

alter table public.student_google_calendar_events enable row level security;
revoke all on public.student_google_calendar_events from public, anon, authenticated;

comment on table public.student_google_calendar_events is
  'Google Calendar event id per booking and student login, written by the sync function. service_role only.';

-- One row for a signed-in login that has a family membership (every student
-- login): connected, the Google email, and when it was connected.
create function public.my_student_google_calendar_status()
returns table (connected boolean, google_email text, connected_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.user_id is not null,
    t.google_email,
    t.connected_at
  from (select auth.uid() as uid) as me
  left join public.student_google_calendar_tokens as t
    on t.user_id = me.uid
  where me.uid is not null
    and exists (select 1 from public.family_members as m where m.user_id = me.uid);
$$;

revoke all on function public.my_student_google_calendar_status() from public, anon;
grant execute on function public.my_student_google_calendar_status() to authenticated;

comment on function public.my_student_google_calendar_status() is
  'The signed-in student''s Google Calendar connection, without tokens.';
