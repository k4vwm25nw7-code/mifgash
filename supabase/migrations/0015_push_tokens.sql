-- Expo push tokens per signed-in device, and a dedupe log for lesson reminders.
-- Tokens are written only through register_push_token; users read and delete
-- their own rows. lesson_reminders_sent is service_role only.

create table public.push_tokens (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

revoke all on public.push_tokens from anon, authenticated;
grant select (token, user_id, platform, created_at, updated_at) on public.push_tokens to authenticated;
grant delete on public.push_tokens to authenticated;

create policy push_tokens_select_own on public.push_tokens
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy push_tokens_delete_own on public.push_tokens
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Upserts the token and assigns it to the caller, so a shared device that signs
-- out and in as someone else pushes only to the current user.
create function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  insert into public.push_tokens (token, user_id, platform)
  values (p_token, v_user, p_platform)
  on conflict (token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        updated_at = now();
end;
$$;

revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

create table public.lesson_reminders_sent (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind text not null check (kind in ('day', 'soon')),
  sent_at timestamptz not null default now(),
  primary key (booking_id, kind)
);

alter table public.lesson_reminders_sent enable row level security;

revoke all on public.lesson_reminders_sent from anon, authenticated;
