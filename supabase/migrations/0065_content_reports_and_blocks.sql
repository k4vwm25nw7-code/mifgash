-- Reports and blocks for user-generated content (Apple guideline 1.2).
-- New tables only. Existing booking RLS and book_slot are unchanged: the app
-- hides blocked profiles and refuses booking and contact. Reports are emailed
-- to the admin by send-tutor-notices (CONTACT_TO) from content_report_emails.

create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('tutor', 'review', 'booking')),
  target_id uuid not null,
  reason text not null check (reason in ('inappropriate', 'spam', 'harassment', 'misleading', 'other')),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'handled')),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid references public.profiles (id) on delete set null
);

create index content_reports_open_idx
  on public.content_reports (created_at)
  where status = 'open';

alter table public.content_reports enable row level security;

revoke all on public.content_reports from anon, authenticated;
grant select (
  id, reporter_id, target_type, target_id, reason, details, status, created_at, handled_at, handled_by
) on public.content_reports to authenticated;
grant insert (reporter_id, target_type, target_id, reason, details)
  on public.content_reports to authenticated;
grant update (status, handled_at, handled_by) on public.content_reports to authenticated;

create policy content_reports_insert_own on public.content_reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid()));

create policy content_reports_admin_select on public.content_reports
  for select to authenticated
  using ((select public.is_admin()));

create policy content_reports_admin_update on public.content_reports
  for update to authenticated
  using ((select public.is_admin()) and status = 'open')
  with check (
    (select public.is_admin())
    and status = 'handled'
    and handled_by = (select auth.uid())
    and handled_at is not null
  );

-- Outbox for the admin mail. Service role only, same shape as the other notice queues.
create table public.content_report_emails (
  report_id uuid not null references public.content_reports (id) on delete cascade,
  channel text not null default 'email' check (channel in ('email')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts int not null default 0,
  primary key (report_id, channel)
);

comment on column public.content_report_emails.attempts is 'failed = attempts >= 8 and sent_at is null';

alter table public.content_report_emails enable row level security;
revoke all on public.content_report_emails from anon, authenticated;

create or replace function public.content_reports_enqueue_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.content_report_emails (report_id)
  values (new.id)
  on conflict do nothing;
  return new;
end;
$$;

revoke all on function public.content_reports_enqueue_email() from public, anon, authenticated;

create trigger content_reports_enqueue_email
  after insert on public.content_reports
  for each row execute function public.content_reports_enqueue_email();

-- Blocks are private to the blocker. The other direction is visible only
-- through block_relation / users_who_blocked_me (no list of someone else's blocks).
create table public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  label text not null default '' check (char_length(label) <= 80),
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index user_blocks_blocked_idx on public.user_blocks (blocked_id);

alter table public.user_blocks enable row level security;

revoke all on public.user_blocks from anon, authenticated;
grant select (blocker_id, blocked_id, label, created_at) on public.user_blocks to authenticated;
grant insert (blocker_id, blocked_id, label) on public.user_blocks to authenticated;
grant delete on public.user_blocks to authenticated;

create policy user_blocks_select_own on public.user_blocks
  for select to authenticated
  using (blocker_id = (select auth.uid()));

create policy user_blocks_insert_own on public.user_blocks
  for insert to authenticated
  with check (
    blocker_id = (select auth.uid())
    and blocker_id <> blocked_id
  );

create policy user_blocks_delete_own on public.user_blocks
  for delete to authenticated
  using (blocker_id = (select auth.uid()));

create or replace function public.block_relation(p_other uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null or p_other is null then 'none'
    when exists (
      select 1 from public.user_blocks b
      where b.blocker_id = (select auth.uid()) and b.blocked_id = p_other
    ) and exists (
      select 1 from public.user_blocks b
      where b.blocker_id = p_other and b.blocked_id = (select auth.uid())
    ) then 'both'
    when exists (
      select 1 from public.user_blocks b
      where b.blocker_id = (select auth.uid()) and b.blocked_id = p_other
    ) then 'blocked'
    when exists (
      select 1 from public.user_blocks b
      where b.blocker_id = p_other and b.blocked_id = (select auth.uid())
    ) then 'blocked_by'
    else 'none'
  end;
$$;

revoke all on function public.block_relation(uuid) from public;
grant execute on function public.block_relation(uuid) to authenticated;

create or replace function public.users_who_blocked_me()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select b.blocker_id
  from public.user_blocks b
  where b.blocked_id = (select auth.uid())
    and (select auth.uid()) is not null;
$$;

revoke all on function public.users_who_blocked_me() from public;
grant execute on function public.users_who_blocked_me() to authenticated;

-- Review ids whose author the caller blocked. Does not return the author id.
create or replace function public.hidden_review_ids(p_tutor uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.id
  from public.reviews r
  join public.user_blocks b
    on b.blocked_id = r.student_id
   and b.blocker_id = (select auth.uid())
  where r.tutor_id = p_tutor
    and (select auth.uid()) is not null;
$$;

revoke all on function public.hidden_review_ids(uuid) from public;
grant execute on function public.hidden_review_ids(uuid) to authenticated;

-- Blocks the review's author without granting select on reviews.student_id.
create or replace function public.block_review_author(p_review uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_author uuid;
  v_name text;
begin
  if v_me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select r.student_id, r.student_first_name into v_author, v_name
  from public.reviews r
  where r.id = p_review;
  if v_author is null then
    raise exception 'no user' using errcode = '22023';
  end if;
  if v_author = v_me then
    raise exception 'cannot block self' using errcode = '22023';
  end if;
  insert into public.user_blocks (blocker_id, blocked_id, label)
  values (v_me, v_author, left(btrim(coalesce(v_name, '')), 80))
  on conflict do nothing;
end;
$$;

revoke all on function public.block_review_author(uuid) from public;
grant execute on function public.block_review_author(uuid) to authenticated;

-- Blocks the other party of a booking the caller can see, without exposing booked_by.
create or replace function public.block_booking_counterparty(p_booking uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_tutor uuid;
  v_booked_by uuid;
  v_profile uuid;
  v_student_name text;
  v_other uuid;
  v_label text := '';
begin
  if v_me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select b.tutor_id, b.booked_by, b.student_profile_id, b.student_name
    into v_tutor, v_booked_by, v_profile, v_student_name
  from public.bookings b
  where b.id = p_booking;
  if not found then
    raise exception 'not found' using errcode = '22023';
  end if;
  if v_tutor = v_me then
    v_other := v_booked_by;
    v_label := left(btrim(coalesce(v_student_name, '')), 80);
  elsif v_profile is not null and public.can_access_student(v_profile) then
    v_other := v_tutor;
    select left(btrim(t.display_name), 80) into v_label
    from public.tutors t
    where t.id = v_tutor;
  else
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_other is null then
    raise exception 'no user' using errcode = '22023';
  end if;
  if v_other = v_me then
    raise exception 'cannot block self' using errcode = '22023';
  end if;
  insert into public.user_blocks (blocker_id, blocked_id, label)
  values (v_me, v_other, coalesce(v_label, ''))
  on conflict do nothing;
end;
$$;

revoke all on function public.block_booking_counterparty(uuid) from public;
grant execute on function public.block_booking_counterparty(uuid) to authenticated;
