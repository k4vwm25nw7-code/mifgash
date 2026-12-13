-- Leaving a family and removing a login from it, the last-parent promotion,
-- and the tutor notice when a family deletion cancels a lesson
-- (bookings.cancel_reason plus the tutor_cancel_emails outbox, sent by the
-- send-tutor-notices Edge Function every 10 minutes).
--
-- A detached login becomes the parent of a family of one (the shape
-- handle_new_user creates). A child takes its profile along (bookings,
-- favorites and reminders follow the profile) unless another login is linked
-- to it; everyone else gets a fresh 'תלמיד/ה' profile. When the last parent
-- goes, the remaining child logins become parents.
--
-- Lock order: detach_member locks the old family, then deletes invites, then
-- locks student profiles, then bookings (the accept_family_invite order); it
-- never locks tutors or lesson types. delete_my_account keeps tutor, family,
-- profiles, bookings.

-- Tutor notice ------------------------------------------------------------------

alter table public.bookings
  add column if not exists cancel_reason text
    check (cancel_reason in ('student_account_deleted'));

grant select (cancel_reason) on public.bookings to authenticated;

-- One email per booking cancelled by a family deletion. service_role only.
create table if not exists public.tutor_cancel_emails (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz
);

alter table public.tutor_cancel_emails enable row level security;
revoke all on public.tutor_cancel_emails from anon, authenticated;

-- Leave / remove ----------------------------------------------------------------

-- Internal: moves p_user out of p_family into a new family of its own.
-- p_actor (the caller) must still be in p_family.
create or replace function public.detach_member(p_user uuid, p_family uuid, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.family_members;
  v_moved uuid;
  v_new uuid;
begin
  perform 1 from public.families f where f.id = p_family for update;

  select * into v_member from public.family_members m where m.user_id = p_user;
  if v_member.family_id is distinct from p_family
     or not exists (select 1 from public.family_members m where m.user_id = p_actor and m.family_id = p_family) then
    raise exception 'family changed, try again' using errcode = '40001';
  end if;
  if not exists (select 1 from public.family_members m where m.family_id = p_family and m.user_id <> p_user) then
    raise exception 'only member' using errcode = '22023';
  end if;

  -- A child takes its profile unless another login is linked to it.
  if v_member.role = 'child' and not exists (
    select 1 from public.family_members m
    where m.student_profile_id = v_member.student_profile_id and m.user_id <> p_user
  ) then
    v_moved := v_member.student_profile_id;
  end if;

  delete from public.family_invites i
  where i.family_id = p_family
    and ((i.created_by = p_user and i.used_at is null) or i.student_profile_id = v_moved);

  perform 1 from public.student_profiles sp where sp.family_id = p_family order by sp.id for update;

  insert into public.families default values returning id into v_new;
  if v_moved is not null then
    update public.student_profiles set family_id = v_new where id = v_moved;
  else
    insert into public.student_profiles (family_id, name) values (v_new, 'תלמיד/ה');
  end if;
  update public.family_members
  set family_id = v_new, role = 'parent', student_profile_id = null
  where user_id = p_user;

  if not exists (select 1 from public.family_members m where m.family_id = p_family and m.role = 'parent') then
    update public.family_members
    set role = 'parent', student_profile_id = null
    where family_id = p_family;
  end if;
  if not exists (select 1 from public.student_profiles sp where sp.family_id = p_family) then
    insert into public.student_profiles (family_id, name) values (p_family, 'תלמיד/ה');
  end if;

  -- A booker who no longer shares a family with the booking's profile.
  update public.bookings b
  set booked_by = null, booked_by_name = ''
  where b.booked_by is not null
    and (b.booked_by = p_user or b.student_profile_id = v_moved)
    and not exists (
      select 1
      from public.family_members m
      join public.student_profiles sp on sp.family_id = m.family_id
      where m.user_id = b.booked_by and sp.id = b.student_profile_id
    );
end;
$$;

create or replace function public.leave_family()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_family uuid := public.my_family_id();
begin
  if v_uid is null or v_family is null then
    raise exception 'not a family member' using errcode = '42501';
  end if;
  perform public.detach_member(v_uid, v_family, v_uid);
end;
$$;

-- Any member may remove another login of its own family.
create or replace function public.remove_family_member(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_family uuid := public.my_family_id();
begin
  if v_uid is null or v_family is null then
    raise exception 'not a family member' using errcode = '42501';
  end if;
  if not exists (select 1 from public.family_members m where m.user_id = p_user and m.family_id = v_family) then
    raise exception 'member not found' using errcode = 'P0002';
  end if;
  perform public.detach_member(p_user, v_family, v_uid);
end;
$$;

-- Account deletion --------------------------------------------------------------

-- Same as 0020, plus: the last parent of a shared family promotes the child
-- logins, and lessons cancelled with the family carry cancel_reason and queue
-- a tutor email.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_family uuid;
  v_profiles uuid[];
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Tutor: cancel upcoming lessons on this calendar, then auth delete drops
  -- tutor data and nulls bookings.tutor_id.
  if exists (select 1 from public.tutors t where t.id = v_uid) then
    perform 1 from public.tutors t where t.id = v_uid for no key update;
    update public.bookings b
    set status = 'cancelled'
    where b.tutor_id = v_uid
      and b.status in ('pending', 'confirmed')
      and b.starts_at > now();
  end if;

  -- Family login: shared family vs last member.
  select m.family_id into v_family
  from public.family_members m
  where m.user_id = v_uid;

  if v_family is not null then
    perform 1 from public.families f where f.id = v_family for update;

    if exists (
      select 1 from public.family_members m
      where m.family_id = v_family and m.user_id <> v_uid
    ) then
      if not exists (
        select 1 from public.family_members m
        where m.family_id = v_family and m.user_id <> v_uid and m.role = 'parent'
      ) then
        update public.family_members
        set role = 'parent', student_profile_id = null
        where family_id = v_family and user_id <> v_uid;
      end if;

      update public.bookings b
      set booked_by_name = ''
      where b.booked_by = v_uid;
    else
      perform 1
      from public.student_profiles sp
      where sp.family_id = v_family
      for update;

      select array_agg(sp.id) into v_profiles
      from public.student_profiles sp
      where sp.family_id = v_family;

      with cancelled as (
        update public.bookings b
        set status = 'cancelled', cancel_reason = 'student_account_deleted'
        where b.student_profile_id = any (v_profiles)
          and b.status in ('pending', 'confirmed')
          and b.starts_at > now()
        returning b.id, b.tutor_id
      )
      insert into public.tutor_cancel_emails (booking_id)
      select c.id from cancelled c where c.tutor_id is not null;

      update public.bookings b
      set student_name = 'תלמיד/ה',
          booked_by_name = '',
          note = ''
      where b.student_profile_id = any (v_profiles);
    end if;
  end if;

  delete from auth.users where id = v_uid;
end;
$$;

-- Function privileges -----------------------------------------------------------

revoke all on function public.detach_member(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.leave_family() from public, anon;
revoke all on function public.remove_family_member(uuid) from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.leave_family() to authenticated;
grant execute on function public.remove_family_member(uuid) to authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- Cron --------------------------------------------------------------------------

-- Every 10 minutes, POST to the send-tutor-notices Edge Function. Vault secret
-- cron_secret must match the function's CRON_SECRET env var. Disable:
-- select cron.unschedule('send-tutor-notices');

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule(j.jobid)
from cron.job as j
where j.jobname = 'send-tutor-notices';

select cron.schedule(
  'send-tutor-notices',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := 'https://splafkvueovbfavyllfd.supabase.co/functions/v1/send-tutor-notices',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);
