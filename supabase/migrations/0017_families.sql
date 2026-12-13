-- Family accounts. Every login belongs to at most one family (every non-tutor
-- login to exactly one): parents manage every student profile of the family,
-- a child login only its own profile. A booking is for a student profile
-- (student_profile_id) and records the login that booked it (booked_by,
-- renamed from student_id); tutors read name snapshots on the booking and get
-- no access to the family tables.
--
-- Per-student tables key on student_profile_id with on delete restrict, use
-- RLS through can_access_student, and add themselves to
-- student_profile_is_empty and merge_student_profile.
--
-- Lock order: tutor row, then lesson type row, then booking rows (unchanged
-- for booking). accept_family_invite locks families (by id), then the invite,
-- then student profiles, then bookings; it never locks tutors or lesson types.

create extension if not exists pgcrypto with schema extensions;

-- Tables ---------------------------------------------------------------------

create table public.families (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table public.student_profiles (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);

create index student_profiles_family_idx on public.student_profiles (family_id);

create table public.family_members (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  role text not null check (role in ('parent', 'child')),
  student_profile_id uuid references public.student_profiles (id) on delete restrict,
  name text not null default '' check (char_length(name) <= 60),
  created_at timestamptz not null default now(),
  check ((role = 'child') = (student_profile_id is not null))
);

create index family_members_family_idx on public.family_members (family_id);

-- Only the sha256 of an invite token is stored; the token is shown once.
create table public.family_invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  token_hash bytea not null unique,
  kind text not null check (kind in ('parent', 'child')),
  student_profile_id uuid references public.student_profiles (id) on delete cascade,
  new_student_name text check (char_length(new_student_name) between 1 and 60),
  inviter_becomes_child boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  used_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Bookings -------------------------------------------------------------------

alter table public.bookings rename column student_id to booked_by;
alter index public.bookings_student_idx rename to bookings_booked_by_idx;

alter table public.bookings
  alter column booked_by drop not null,
  drop constraint bookings_student_id_fkey,
  add constraint bookings_booked_by_fkey
    foreign key (booked_by) references public.profiles (id) on delete set null,
  add column student_profile_id uuid references public.student_profiles (id) on delete cascade,
  add column student_name text not null default '',
  add column booked_by_name text not null default '';

-- Data migration: every non-tutor login, and every login with a booking,
-- becomes the parent of a family of one with one student profile, and its
-- bookings become that profile's.
do $$
declare
  v_before bigint;
  v_after bigint;
  v_family uuid;
  v_profile uuid;
  v_name text;
  r record;
begin
  select count(*) into v_before from public.bookings;

  for r in
    select p.id, left(btrim(p.full_name), 60) as full_name
    from public.profiles p
    where (p.role <> 'tutor' or exists (select 1 from public.bookings b where b.booked_by = p.id))
      and not exists (select 1 from public.family_members m where m.user_id = p.id)
  loop
    v_name := coalesce(nullif(r.full_name, ''), 'תלמיד/ה');
    insert into public.families default values returning id into v_family;
    insert into public.student_profiles (family_id, name) values (v_family, v_name) returning id into v_profile;
    insert into public.family_members (user_id, family_id, role, name) values (r.id, v_family, 'parent', r.full_name);
    update public.bookings set student_profile_id = v_profile, student_name = v_name where booked_by = r.id;
  end loop;

  select count(*) into v_after from public.bookings;
  if v_after <> v_before then
    raise exception 'family migration changed the booking count (% -> %)', v_before, v_after;
  end if;
end;
$$;

alter table public.bookings alter column student_profile_id set not null;
create index bookings_student_profile_idx on public.bookings (student_profile_id);

-- Helpers --------------------------------------------------------------------

create function public.my_family_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.family_id from public.family_members m where m.user_id = (select auth.uid());
$$;

create function public.is_parent_of(p_family uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.family_members m
    where m.user_id = (select auth.uid()) and m.family_id = p_family and m.role = 'parent'
  );
$$;

-- Parent: every profile of the family. Child: its own profile. Otherwise none.
create function public.my_student_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select sp.id
  from public.family_members m
  join public.student_profiles sp on sp.family_id = m.family_id
  where m.user_id = (select auth.uid())
    and (m.role = 'parent' or sp.id = m.student_profile_id);
$$;

-- The single gate for every per-student table.
create function public.can_access_student(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.my_student_ids() s where s = p_student);
$$;

-- Internal: a profile holds no data. Per-student tables add their own check.
create function public.student_profile_is_empty(p uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.bookings b where b.student_profile_id = p);
$$;

-- Internal: moves all data of p_from to p_into. Per-student tables add their
-- own repointing. Name snapshots on bookings are kept.
create function public.merge_student_profile(p_from uuid, p_into uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.bookings set student_profile_id = p_into where student_profile_id = p_from;
end;
$$;

-- A family without members is deleted, with its profiles and their bookings.
create function public.family_members_drop_empty_family()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.families f
  where f.id = old.family_id
    and not exists (select 1 from public.family_members m where m.family_id = old.family_id);
  return null;
end;
$$;

create trigger family_members_drop_empty_family
  after delete on public.family_members
  for each row execute function public.family_members_drop_empty_family();

-- New auth user -> student profile, and the parent of a family of one.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family uuid;
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  if not exists (select 1 from public.family_members m where m.user_id = new.id) then
    insert into public.families default values returning id into v_family;
    insert into public.family_members (user_id, family_id, role) values (new.id, v_family, 'parent');
    insert into public.student_profiles (family_id, name) values (v_family, 'תלמיד/ה');
  end if;
  return new;
end;
$$;

-- Booking --------------------------------------------------------------------

drop function public.book_slot(uuid, timestamptz, text);
drop function public.create_booking(uuid, uuid, timestamptz, text, boolean);

-- Same as 0005, for a student profile: snapshots the profile name and, when a
-- parent with a different non-empty name books, the parent's name.
create function public.create_booking(
  p_student_profile uuid,
  p_booked_by uuid,
  p_lesson_type uuid,
  p_starts_at timestamptz,
  p_note text,
  p_confirmed boolean
)
returns table (booking_id uuid, booking_status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tutor_id uuid;
  v_tutor_status text;
  v_student_name text;
  v_booked_by_name text;
  v_status text;
  v_id uuid;
begin
  select lt.tutor_id into v_tutor_id from public.lesson_types lt where lt.id = p_lesson_type;
  if not found then
    raise exception 'lesson type not found' using errcode = 'P0002';
  end if;
  if v_tutor_id = p_booked_by then
    raise exception 'cannot book your own tutor profile' using errcode = '42501';
  end if;
  select t.status into v_tutor_status from public.tutors t where t.id = v_tutor_id for no key update;
  if v_tutor_status is distinct from 'approved' then
    raise exception 'slot not available: tutor is not approved' using errcode = '22023';
  end if;

  select sp.name into v_student_name from public.student_profiles sp where sp.id = p_student_profile;
  if not found then
    raise exception 'student not found' using errcode = 'P0002';
  end if;
  select coalesce(max(m.name), '') into v_booked_by_name
  from public.family_members m
  join public.student_profiles sp on sp.family_id = m.family_id and sp.id = p_student_profile
  where m.user_id = p_booked_by and m.role = 'parent' and m.name <> '' and m.name <> v_student_name;

  insert into public.bookings (
    booked_by, student_profile_id, student_name, booked_by_name,
    tutor_id, lesson_type_id, starts_at, ends_at, blocked, note, status
  )
  select
    p_booked_by,
    p_student_profile,
    v_student_name,
    v_booked_by_name,
    lt.tutor_id,
    lt.id,
    p_starts_at,
    p_starts_at + make_interval(mins => lt.minutes),
    tstzrange(p_starts_at, p_starts_at + make_interval(mins => lt.minutes + tu.buffer_min)),
    btrim(coalesce(p_note, '')),
    case when p_confirmed or tu.auto_confirm then 'confirmed' else 'pending' end
  from public.lesson_types lt
  join public.tutors tu on tu.id = lt.tutor_id
  where lt.id = p_lesson_type
    and lt.tutor_id is distinct from p_booked_by
    and exists (
      select 1
      from public.free_slots_at(lt.tutor_id, lt.id, (p_starts_at at time zone 'Asia/Jerusalem')::date, now()) s
      where s = p_starts_at
    )
  returning id, status into v_id, v_status;

  if v_id is null then
    raise exception 'slot not available' using errcode = '22023';
  end if;
  return query select v_id, v_status;
end;
$$;

-- p_student null: a child books for its own profile, a parent for the
-- family's only profile.
create function public.book_slot(
  p_lesson_type uuid,
  p_starts_at timestamptz,
  p_note text default '',
  p_student uuid default null
)
returns table (booking_id uuid, booking_status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_student uuid := p_student;
  v_ids uuid[];
begin
  if not exists (select 1 from public.profiles where id = v_uid and role = 'student') then
    raise exception 'only students can book lessons' using errcode = '42501';
  end if;
  if v_student is null then
    select array_agg(s) into v_ids from public.my_student_ids() s;
    if coalesce(cardinality(v_ids), 0) <> 1 then
      raise exception 'choose a student' using errcode = '22023';
    end if;
    v_student := v_ids[1];
  end if;
  if not public.can_access_student(v_student) then
    raise exception 'student not found' using errcode = 'P0002';
  end if;
  return query
    select * from public.create_booking(v_student, v_uid, p_lesson_type, p_starts_at, p_note, false);
end;
$$;

-- Same as 0006; the student side is every login that can access the profile.
create or replace function public.set_booking_status(p_booking uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_booking public.bookings;
  v_is_tutor_or_admin boolean;
begin
  select * into v_booking from public.bookings where id = p_booking for update;
  if not found
     or not (public.can_access_student(v_booking.student_profile_id)
             or v_booking.tutor_id = v_uid
             or public.is_admin()) then
    raise exception 'booking not found' using errcode = 'P0002';
  end if;
  v_is_tutor_or_admin := v_booking.tutor_id = v_uid or public.is_admin();

  if p_status in ('confirmed', 'declined') then
    if not v_is_tutor_or_admin then
      raise exception 'only the tutor or an admin can confirm or decline' using errcode = '42501';
    end if;
    if v_booking.status <> 'pending' then
      raise exception 'invalid booking status transition % -> %', v_booking.status, p_status
        using errcode = '22023';
    end if;
  elsif p_status = 'cancelled' then
    if v_booking.status not in ('pending', 'confirmed') then
      raise exception 'invalid booking status transition % -> %', v_booking.status, p_status
        using errcode = '22023';
    end if;
    if not v_is_tutor_or_admin
       and now() >= v_booking.starts_at - make_interval(hours => v_booking.cancel_window_hours) then
      raise exception 'too late to cancel: inside the cancellation window' using errcode = '42501';
    end if;
  else
    raise exception 'invalid booking status %', p_status using errcode = '22023';
  end if;

  update public.bookings set status = p_status where id = p_booking;
end;
$$;

-- Same as 0006, for the booking's student profile and original booker.
create or replace function public.reschedule_booking(p_booking uuid, p_starts_at timestamptz)
returns table (booking_id uuid, booking_status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
begin
  perform 1 from public.tutors t
  where t.id = (select b.tutor_id from public.bookings b where b.id = p_booking)
  for no key update;
  perform public.set_booking_status(p_booking, 'cancelled');
  select * into v_booking from public.bookings where id = p_booking;
  if v_booking.starts_at = p_starts_at then
    raise exception 'the lesson is already at this time' using errcode = '22023';
  end if;
  if v_booking.lesson_type_id is null then
    raise exception 'the lesson type no longer exists' using errcode = '22023';
  end if;
  return query
    select * from public.create_booking(
      v_booking.student_profile_id,
      v_booking.booked_by,
      v_booking.lesson_type_id,
      p_starts_at,
      v_booking.note,
      v_booking.tutor_id = (select auth.uid()) or public.is_admin()
    );
end;
$$;

-- Invites --------------------------------------------------------------------

-- child: a parent invites a login for an existing profile (p_student) or a
-- new one (p_new_student_name). parent: any member invites a parent; with
-- p_inviter_is_child a parent caller becomes the child of p_student once the
-- invite is accepted. Returns the token once.
create function public.create_family_invite(
  p_kind text,
  p_student uuid default null,
  p_new_student_name text default null,
  p_inviter_is_child boolean default false
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.family_members;
  v_name text := nullif(btrim(coalesce(p_new_student_name, '')), '');
  v_token text;
begin
  select * into v_member from public.family_members where user_id = (select auth.uid());
  if not found then
    raise exception 'not a family member' using errcode = '42501';
  end if;
  if p_kind not in ('parent', 'child') then
    raise exception 'invalid invite kind %', p_kind using errcode = '22023';
  end if;
  if (p_kind = 'child' or coalesce(p_inviter_is_child, false)) and v_member.role <> 'parent' then
    raise exception 'only a parent can do this' using errcode = '42501';
  end if;
  if p_kind = 'child' then
    if coalesce(p_inviter_is_child, false) or (p_student is null) = (v_name is null) then
      raise exception 'choose a student or a new name' using errcode = '22023';
    end if;
  elsif coalesce(p_inviter_is_child, false) then
    if p_student is null or v_name is not null then
      raise exception 'choose a student' using errcode = '22023';
    end if;
  elsif p_student is not null or v_name is not null then
    raise exception 'a parent invite has no student' using errcode = '22023';
  end if;
  if p_student is not null and not exists (
    select 1 from public.student_profiles sp where sp.id = p_student and sp.family_id = v_member.family_id
  ) then
    raise exception 'student not found' using errcode = 'P0002';
  end if;
  if char_length(v_name) > 60 then
    raise exception 'name too long' using errcode = '22023';
  end if;

  v_token := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  insert into public.family_invites (
    family_id, token_hash, kind, student_profile_id, new_student_name, inviter_becomes_child, created_by
  )
  values (
    v_member.family_id, extensions.digest(v_token, 'sha256'), p_kind, p_student, v_name,
    coalesce(p_inviter_is_child, false), v_member.user_id
  );
  return v_token;
end;
$$;

-- What the join screen shows; nothing beyond this invite.
-- status: 'open' | 'expired' | 'used'.
create function public.peek_family_invite(p_token text)
returns table (kind text, student_name text, inviter_name text, expires_at timestamptz, status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
    select i.kind,
           coalesce(sp.name, i.new_student_name),
           coalesce(m.name, ''),
           i.expires_at,
           case when i.used_at is not null then 'used'
                when i.expires_at <= now() then 'expired'
                else 'open' end
    from public.family_invites i
    left join public.student_profiles sp on sp.id = i.student_profile_id
    left join public.family_members m on m.user_id = i.created_by and m.family_id = i.family_id
    where i.token_hash = extensions.digest(coalesce(p_token, ''), 'sha256');
  if not found then
    raise exception 'invite not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Joins the invite's family, merging the caller's current family G into it:
-- refused if G has another member; profiles without data are dropped; as a
-- parent every other profile of G moves in; as a child at most one profile
-- may remain, and it is merged into (or, for a new-profile invite, becomes)
-- the invited profile. G is then deleted. Returns the family id.
create function public.accept_family_invite(p_token text, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_hash bytea := extensions.digest(coalesce(p_token, ''), 'sha256');
  v_target uuid;
  v_own uuid;
  v_invite public.family_invites;
  v_member public.family_members;
  v_keep uuid[] := '{}';
  v_profile uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select i.family_id into v_target from public.family_invites i where i.token_hash = v_hash;
  if not found then
    raise exception 'invite not found' using errcode = 'P0002';
  end if;
  v_own := public.my_family_id();

  perform 1 from public.families f where f.id in (v_target, v_own) order by f.id for update;
  select * into v_invite from public.family_invites i where i.token_hash = v_hash for update;
  if not found or v_invite.family_id <> v_target then
    raise exception 'invite not found' using errcode = 'P0002';
  end if;
  select * into v_member from public.family_members m where m.user_id = v_uid;
  if v_member.family_id is distinct from v_own then
    raise exception 'family changed, try again' using errcode = '40001';
  end if;

  if v_invite.used_at is not null then
    raise exception 'invite already used' using errcode = '22023';
  end if;
  if v_invite.expires_at <= now() then
    raise exception 'invite expired' using errcode = '22023';
  end if;
  if v_own = v_target then
    raise exception 'already a member' using errcode = '22023';
  end if;

  if v_own is not null then
    if exists (select 1 from public.family_members m where m.family_id = v_own and m.user_id <> v_uid) then
      raise exception 'your family has other members' using errcode = '42501';
    end if;
    perform 1 from public.student_profiles sp where sp.family_id = v_own order by sp.id for update;
    select coalesce(array_agg(sp.id order by sp.created_at, sp.id), '{}') into v_keep
    from public.student_profiles sp
    where sp.family_id = v_own and not public.student_profile_is_empty(sp.id);
    if v_invite.kind = 'child' and cardinality(v_keep) > 1 then
      raise exception 'a parent of other children cannot join as a child' using errcode = '42501';
    end if;
  end if;
  if v_invite.student_profile_id is not null then
    perform 1 from public.student_profiles sp
    where sp.id = v_invite.student_profile_id and sp.family_id = v_target
    for update;
    if not found then
      raise exception 'invite not found' using errcode = 'P0002';
    end if;
  end if;

  if v_invite.kind = 'parent' then
    update public.student_profiles set family_id = v_target where id = any (v_keep);
  elsif v_invite.student_profile_id is not null then
    v_profile := v_invite.student_profile_id;
    if cardinality(v_keep) = 1 then
      perform public.merge_student_profile(v_keep[1], v_profile);
    end if;
  elsif cardinality(v_keep) = 1 then
    update public.student_profiles
    set family_id = v_target, name = v_invite.new_student_name
    where id = v_keep[1]
    returning id into v_profile;
  else
    insert into public.student_profiles (family_id, name)
    values (v_target, v_invite.new_student_name)
    returning id into v_profile;
  end if;

  delete from public.family_members where user_id = v_uid;
  insert into public.family_members (user_id, family_id, role, student_profile_id, name)
  values (v_uid, v_target, v_invite.kind, v_profile, btrim(coalesce(p_name, '')));

  if v_invite.inviter_becomes_child then
    update public.family_members
    set role = 'child', student_profile_id = v_invite.student_profile_id
    where user_id = v_invite.created_by and family_id = v_target and role = 'parent';
  end if;

  update public.family_invites set used_at = now(), used_by = v_uid where id = v_invite.id;
  return v_target;
end;
$$;

-- Function privileges --------------------------------------------------------

revoke all on function public.my_family_id() from public, anon;
revoke all on function public.is_parent_of(uuid) from public, anon;
revoke all on function public.my_student_ids() from public, anon;
revoke all on function public.can_access_student(uuid) from public, anon;
revoke all on function public.student_profile_is_empty(uuid) from public, anon, authenticated;
revoke all on function public.merge_student_profile(uuid, uuid) from public, anon, authenticated;
revoke all on function public.family_members_drop_empty_family() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.create_booking(uuid, uuid, uuid, timestamptz, text, boolean) from public, anon, authenticated;
revoke all on function public.book_slot(uuid, timestamptz, text, uuid) from public, anon;
revoke all on function public.set_booking_status(uuid, text) from public, anon;
revoke all on function public.reschedule_booking(uuid, timestamptz) from public, anon;
revoke all on function public.create_family_invite(text, uuid, text, boolean) from public, anon;
revoke all on function public.peek_family_invite(text) from public, anon;
revoke all on function public.accept_family_invite(text, text) from public, anon;
grant execute on function public.my_family_id() to authenticated;
grant execute on function public.is_parent_of(uuid) to authenticated;
grant execute on function public.my_student_ids() to authenticated;
grant execute on function public.can_access_student(uuid) to authenticated;
grant execute on function public.book_slot(uuid, timestamptz, text, uuid) to authenticated;
grant execute on function public.set_booking_status(uuid, text) to authenticated;
grant execute on function public.reschedule_booking(uuid, timestamptz) to authenticated;
grant execute on function public.create_family_invite(text, uuid, text, boolean) to authenticated;
grant execute on function public.peek_family_invite(text) to authenticated;
grant execute on function public.accept_family_invite(text, text) to authenticated;

-- Table privileges -----------------------------------------------------------

revoke all on public.families, public.student_profiles, public.family_members, public.family_invites
  from anon, authenticated;

grant select (id, created_at) on public.families to authenticated;
grant select (id, family_id, name, created_at) on public.student_profiles to authenticated;
grant insert (family_id, name) on public.student_profiles to authenticated;
grant update (name) on public.student_profiles to authenticated;
grant select (user_id, family_id, role, student_profile_id, name, created_at) on public.family_members to authenticated;
grant update (name) on public.family_members to authenticated;

-- booked_by is not readable by clients.
revoke select on public.bookings from anon, authenticated;
grant select (id, tutor_id, lesson_type_id, starts_at, ends_at, note, status, created_at,
              cancel_window_hours, paid_via, student_profile_id, student_name, booked_by_name)
  on public.bookings to authenticated;

-- RLS ------------------------------------------------------------------------

alter table public.families enable row level security;
alter table public.student_profiles enable row level security;
alter table public.family_members enable row level security;
alter table public.family_invites enable row level security;

create policy families_select_own on public.families
  for select to authenticated
  using (id = (select public.my_family_id()));

create policy student_profiles_select_accessible on public.student_profiles
  for select to authenticated
  using (public.can_access_student(id));

create policy student_profiles_insert_parent on public.student_profiles
  for insert to authenticated
  with check (public.is_parent_of(family_id));

create policy student_profiles_update_parent on public.student_profiles
  for update to authenticated
  using (public.is_parent_of(family_id))
  with check (public.is_parent_of(family_id));

-- A child sees itself and the parents, never a sibling login.
create policy family_members_select on public.family_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_parent_of(family_id)
    or (role = 'parent' and family_id = (select public.my_family_id()))
  );

create policy family_members_update_own on public.family_members
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy bookings_select_party_or_admin on public.bookings;
create policy bookings_select_party_or_admin on public.bookings
  for select to authenticated
  using (
    public.can_access_student(student_profile_id)
    or tutor_id = (select auth.uid())
    or (select public.is_admin())
  );

drop policy tutor_private_select on public.tutor_private;
create policy tutor_private_select on public.tutor_private
  for select to authenticated
  using (
    tutor_id = (select auth.uid())
    or (select public.is_admin())
    or exists (
      select 1 from public.bookings b
      where b.tutor_id = tutor_private.tutor_id
        and public.can_access_student(b.student_profile_id)
        and b.status = 'confirmed'
    )
  );

-- Reviews stay one per login and tutor.
drop policy reviews_insert_after_lesson on public.reviews;
create policy reviews_insert_after_lesson on public.reviews
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and exists (
      select 1 from public.bookings b
      where b.tutor_id = reviews.tutor_id
        and public.can_access_student(b.student_profile_id)
        and b.status = 'confirmed'
        and b.ends_at < now()
    )
  );
