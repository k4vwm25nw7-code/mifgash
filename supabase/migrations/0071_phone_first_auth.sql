-- Phone-first sign-in: WhatsApp lesson notices stay off until the person
-- approves, and a notice with no deliverable email is kept in the app.
-- Additive: the existing whatsapp_opt_in default changes for new rows only
-- (current rows keep their value), one new nullable column on profiles, and
-- one new table. No existing policy, grant, or auth trigger is replaced.

alter table public.profiles
  alter column whatsapp_opt_in set default false;

comment on column public.profiles.whatsapp_opt_in is
  'True only after the person approves WhatsApp lesson notices. New accounts start off.';

alter table public.profiles
  add column whatsapp_prompted_at timestamptz;

comment on column public.profiles.whatsapp_prompted_at is
  'When the one-time WhatsApp consent prompt was answered. Null means not asked yet.';

grant select (whatsapp_prompted_at) on public.profiles to authenticated;
grant update (whatsapp_prompted_at) on public.profiles to authenticated;

create table public.in_app_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z0-9_]{1,64}$'),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

comment on table public.in_app_notices is
  'Lesson and account notices kept in the app when WhatsApp was not sent and there is no deliverable email. Service role inserts; the owner reads and marks read.';

alter table public.in_app_notices enable row level security;

revoke all on public.in_app_notices from anon, authenticated;

grant select (id, user_id, kind, title, body, created_at, read_at)
  on public.in_app_notices to authenticated;
grant update (read_at) on public.in_app_notices to authenticated;

create policy in_app_notices_select_own on public.in_app_notices
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy in_app_notices_update_own on public.in_app_notices
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
