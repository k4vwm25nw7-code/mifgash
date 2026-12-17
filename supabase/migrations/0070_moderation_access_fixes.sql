-- Access fixes. Not additive: replaces create_booking and tutor_is_listable,
-- narrows user_blocks select, and revokes a trigger function.
-- 1. create_booking refuses a student booking or reschedule when the caller
--    and the tutor have a block in either direction.
-- 2. content_reports: at most 10 reports an hour per reporter, and one open
--    report per reporter and target.
-- 3. tutor_is_listable is false unless the tutor is approved.
-- 4. Clients cannot select user_blocks.blocked_id. Own blocks come from
--    my_blocks(), which returns that id only for a tutor the caller can see.
--    users_who_blocked_me() returns tutors only.
-- 5. tutors_bagrut_units_prune is not executable by clients.

-- 1. Same as 0045, plus the block check. Only the student side (p_confirmed
-- false: book_slot and a student's reschedule_booking) is checked. A tutor or
-- admin moving an existing lesson is not. The check reads user_blocks after
-- the tutor row lock and takes no further locks.
create or replace function public.create_booking(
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
  v_uid uuid := (select auth.uid());
  v_tutor_id uuid;
  v_tutor_status text;
  v_tutor_is_demo boolean;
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
  select t.status, t.is_demo into v_tutor_status, v_tutor_is_demo
  from public.tutors t where t.id = v_tutor_id for no key update;
  if v_tutor_is_demo then
    raise exception 'demo tutor' using errcode = '22023';
  end if;
  if v_tutor_status is distinct from 'approved' then
    raise exception 'slot not available: tutor is not approved' using errcode = '22023';
  end if;
  if not p_confirmed and exists (
    select 1
    from public.user_blocks b
    where (b.blocker_id = v_uid and b.blocked_id = v_tutor_id)
       or (b.blocker_id = v_tutor_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked user' using errcode = '42501';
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

revoke all on function public.create_booking(uuid, uuid, uuid, timestamptz, text, boolean) from public, anon, authenticated;

-- 2. Report limits. The advisory lock serializes one reporter's inserts so
-- concurrent requests cannot pass the count together.
create index content_reports_reporter_idx
  on public.content_reports (reporter_id, created_at);

create function public.content_reports_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('content_reports:' || new.reporter_id::text, 0));
  if exists (
    select 1
    from public.content_reports r
    where r.reporter_id = new.reporter_id
      and r.target_type = new.target_type
      and r.target_id = new.target_id
      and r.status = 'open'
  ) then
    raise exception 'already reported' using errcode = '23505';
  end if;
  if (
    select count(*)
    from public.content_reports r
    where r.reporter_id = new.reporter_id
      and r.created_at > now() - interval '1 hour'
  ) >= 10 then
    raise exception 'too many reports' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke all on function public.content_reports_limit() from public, anon, authenticated;

create trigger content_reports_limit
  before insert on public.content_reports
  for each row execute function public.content_reports_limit();

-- 3. Callers that already require status = 'approved' keep the same rows.
-- A direct call no longer reports that some other id has a lesson type and hours.
create or replace function public.tutor_is_listable(p_tutor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.tutors t where t.id = p_tutor and t.status = 'approved')
    and exists (select 1 from public.lesson_types lt where lt.tutor_id = p_tutor)
    and exists (select 1 from public.availability_rules r where r.tutor_id = p_tutor);
$$;

revoke all on function public.tutor_is_listable(uuid) from public;
grant execute on function public.tutor_is_listable(uuid) to anon, authenticated;

-- 4. Opaque block handle. Clients delete their own blocks by it.
alter table public.user_blocks
  add column id uuid not null default gen_random_uuid();
alter table public.user_blocks
  add constraint user_blocks_id_key unique (id);

revoke all on table public.user_blocks from authenticated;
grant select (id, blocker_id, label, created_at) on public.user_blocks to authenticated;
grant insert (blocker_id, blocked_id, label) on public.user_blocks to authenticated;
grant delete on public.user_blocks to authenticated;

-- True when the caller may already know this login id: an approved listed
-- tutor, or a tutor the caller's family has a lesson with.
create function public.visible_tutor_id(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tutors t
    where t.id = p_user
      and ((t.status = 'approved' and public.tutor_is_listable(t.id))
           or public.caller_has_booking_with(t.id))
  );
$$;

revoke all on function public.visible_tutor_id(uuid) from public, anon, authenticated;

create function public.my_blocks()
returns table (id uuid, blocked_id uuid, label text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id,
         case when public.visible_tutor_id(b.blocked_id) then b.blocked_id end,
         b.label,
         b.created_at
  from public.user_blocks b
  where b.blocker_id = (select auth.uid())
    and (select auth.uid()) is not null
  order by b.created_at desc;
$$;

revoke all on function public.my_blocks() from public, anon;
grant execute on function public.my_blocks() to authenticated;

-- Only blockers who are tutors the caller can see.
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
    and (select auth.uid()) is not null
    and public.visible_tutor_id(b.blocker_id);
$$;

revoke all on function public.users_who_blocked_me() from public, anon;
grant execute on function public.users_who_blocked_me() to authenticated;

-- 5. Trigger functions need no execute grant. The trigger still fires.
revoke all on function public.tutors_bagrut_units_prune() from public, anon, authenticated;
