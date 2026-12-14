-- Regular students (v1). A tutor keeps a private list of students found
-- outside Mifgash, gives each one weekly lessons (series) and keeps a short
-- private note per lesson. Occurrences of active students' series, plus the
-- tutor's buffer, are busy time: free_slots_at (so book_slot,
-- reschedule_booking, tutors_available_on and tutor_stats) and tutor_busy
-- respect them. Only the owning tutor reads or writes any of it; admins,
-- families and anon get nothing. A demoted tutor can read but not write.
--
-- Lock order (same as the rest of the schema): tutor row (for no key update),
-- then the tutor_students row (for key share), then the series row, then
-- entries; bookings are only read.

-- Tables -------------------------------------------------------------------

create table public.tutor_students (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  name text not null constraint tutor_students_name_check
    check (char_length(btrim(name)) between 1 and 60 and char_length(name) <= 60),
  phone text constraint tutor_students_phone_check check (phone ~ '^\+9725[0-9]{8}$'),
  parent_name text not null default '' constraint tutor_students_parent_name_check
    check (char_length(parent_name) <= 60),
  parent_phone text constraint tutor_students_parent_phone_check check (parent_phone ~ '^\+9725[0-9]{8}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint tutor_students_id_tutor_key unique (id, tutor_id)
);

create index tutor_students_tutor_idx on public.tutor_students (tutor_id);

create table public.tutor_lesson_series (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  tutor_student_id uuid not null,
  weekday smallint not null check (weekday between 0 and 6),
  start_min integer not null check (start_min between 360 and 1425 and start_min % 15 = 0),
  minutes integer not null check (minutes in (30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180)),
  lesson_type_id uuid references public.lesson_types (id) on delete set null,
  first_day date not null,
  last_day date,
  created_at timestamptz not null default now(),
  constraint tutor_lesson_series_end_check check (start_min + minutes <= 1440),
  constraint tutor_lesson_series_days_check check (last_day is null or last_day >= first_day),
  constraint tutor_lesson_series_id_tutor_key unique (id, tutor_id),
  constraint tutor_lesson_series_student_fkey foreign key (tutor_student_id, tutor_id)
    references public.tutor_students (id, tutor_id) on delete cascade
);

create index tutor_lesson_series_tutor_idx on public.tutor_lesson_series (tutor_id);
create index tutor_lesson_series_student_idx on public.tutor_lesson_series (tutor_student_id);
create index tutor_lesson_series_lesson_type_idx on public.tutor_lesson_series (lesson_type_id);

-- One row per occurrence the tutor touched: cancelled, moved or noted.
create table public.tutor_lesson_entries (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  series_id uuid not null,
  occurrence_day date not null,
  cancelled boolean not null default false,
  moved_to timestamptz,
  note text not null default '' constraint tutor_lesson_entries_note_check check (char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  constraint tutor_lesson_entries_state_check check (not (cancelled and moved_to is not null)),
  -- Israel's UTC offsets are whole hours, so the UTC grid is the local grid.
  constraint tutor_lesson_entries_grid_check
    check (moved_to is null or (extract(epoch from moved_to)::bigint % 900 = 0)),
  constraint tutor_lesson_entries_occurrence_key unique (series_id, occurrence_day),
  constraint tutor_lesson_entries_series_fkey foreign key (series_id, tutor_id)
    references public.tutor_lesson_series (id, tutor_id) on delete cascade
);

create index tutor_lesson_entries_tutor_idx on public.tutor_lesson_entries (tutor_id);

-- An entry belongs to a real occurrence: the series weekday, inside its days.
create function public.tutor_lesson_entries_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.tutor_lesson_series s
    where s.id = new.series_id
      and s.weekday = extract(dow from new.occurrence_day)
      and new.occurrence_day >= s.first_day
      and (s.last_day is null or new.occurrence_day <= s.last_day)
  ) then
    raise exception 'not an occurrence of the series' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger tutor_lesson_entries_check
  before insert or update on public.tutor_lesson_entries
  for each row execute function public.tutor_lesson_entries_check();

-- RLS ----------------------------------------------------------------------

alter table public.tutor_students enable row level security;
alter table public.tutor_lesson_series enable row level security;
alter table public.tutor_lesson_entries enable row level security;

create policy tutor_students_select_own on public.tutor_students
  for select to authenticated
  using (tutor_id = (select auth.uid()));
create policy tutor_students_insert_own on public.tutor_students
  for insert to authenticated
  with check (tutor_id = (select auth.uid()) and (select public.is_tutor()));
create policy tutor_students_update_own on public.tutor_students
  for update to authenticated
  using (tutor_id = (select auth.uid()) and (select public.is_tutor()))
  with check (tutor_id = (select auth.uid()) and (select public.is_tutor()));
create policy tutor_students_delete_own on public.tutor_students
  for delete to authenticated
  using (tutor_id = (select auth.uid()) and (select public.is_tutor()));

create policy tutor_lesson_series_select_own on public.tutor_lesson_series
  for select to authenticated
  using (tutor_id = (select auth.uid()));

create policy tutor_lesson_entries_select_own on public.tutor_lesson_entries
  for select to authenticated
  using (tutor_id = (select auth.uid()));
create policy tutor_lesson_entries_insert_own on public.tutor_lesson_entries
  for insert to authenticated
  with check (
    tutor_id = (select auth.uid())
    and (select public.is_tutor())
    and exists (
      select 1 from public.tutor_lesson_series s
      where s.id = tutor_lesson_entries.series_id and s.tutor_id = (select auth.uid())
    )
  );
create policy tutor_lesson_entries_update_own on public.tutor_lesson_entries
  for update to authenticated
  using (tutor_id = (select auth.uid()) and (select public.is_tutor()))
  with check (tutor_id = (select auth.uid()) and (select public.is_tutor()));

-- Grants -------------------------------------------------------------------

revoke all on public.tutor_students from anon, authenticated;
revoke all on public.tutor_lesson_series from anon, authenticated;
revoke all on public.tutor_lesson_entries from anon, authenticated;

grant select on public.tutor_students to authenticated;
grant insert (tutor_id, name, phone, parent_name, parent_phone, active) on public.tutor_students to authenticated;
grant update (name, phone, parent_name, parent_phone, active) on public.tutor_students to authenticated;
grant delete on public.tutor_students to authenticated;

-- Series change only through the RPCs below.
grant select on public.tutor_lesson_series to authenticated;

-- cancelled and moved_to change only through set_series_occurrence.
grant select on public.tutor_lesson_entries to authenticated;
grant insert (tutor_id, series_id, occurrence_day, note) on public.tutor_lesson_entries to authenticated;
grant update (note) on public.tutor_lesson_entries to authenticated;

-- Occurrences --------------------------------------------------------------

-- Internal. The tutor's lessons from active students' series whose local day
-- lies in [p_from, p_to]: regular occurrences (not on a day off, not
-- cancelled, not moved) plus moved occurrences by the day they moved to.
-- blocked adds the tutor's buffer, like bookings.blocked. expandSeries in
-- src/lib/domain.ts mirrors it.
create function public.tutor_series_occurrences(p_tutor uuid, p_from date, p_to date)
returns table (
  series_id uuid,
  occurrence_day date,
  starts_at timestamptz,
  ends_at timestamptz,
  blocked tstzrange
)
language sql
stable
security definer
set search_path = ''
as $$
  with s as (
    select se.*, tu.buffer_min
    from public.tutor_lesson_series se
    join public.tutor_students st on st.id = se.tutor_student_id and st.active
    join public.tutors tu on tu.id = se.tutor_id
    where se.tutor_id = p_tutor
  ),
  regular as (
    select s.id, d.day,
           (d.day + make_interval(mins => s.start_min)) at time zone 'Asia/Jerusalem' as starts_at,
           s.minutes, s.buffer_min
    from s
    cross join lateral (
      select greatest(s.first_day, p_from) + n as day
      from generate_series(0, least(coalesce(s.last_day, p_to), p_to) - greatest(s.first_day, p_from)) as n
    ) d
    where extract(dow from d.day) = s.weekday
      and not exists (
        select 1 from public.time_off o
        where o.tutor_id = p_tutor and d.day between o.first_day and o.last_day
      )
      and not exists (
        select 1 from public.tutor_lesson_entries e
        where e.series_id = s.id and e.occurrence_day = d.day and (e.cancelled or e.moved_to is not null)
      )
  ),
  moved as (
    select s.id, e.occurrence_day as day, e.moved_to as starts_at, s.minutes, s.buffer_min
    from s
    join public.tutor_lesson_entries e on e.series_id = s.id
    where e.moved_to is not null
      and (e.moved_to at time zone 'Asia/Jerusalem')::date between p_from and p_to
      and e.occurrence_day >= s.first_day
      and (s.last_day is null or e.occurrence_day <= s.last_day)
  ),
  occ as (
    select * from regular
    union all
    select * from moved
  )
  select occ.id, occ.day, occ.starts_at,
         occ.starts_at + make_interval(mins => occ.minutes),
         tstzrange(occ.starts_at, occ.starts_at + make_interval(mins => occ.minutes + occ.buffer_min))
  from occ;
$$;

-- Internal. True when a future occurrence of p_series (only the one of p_day
-- when given) overlaps an active booking or another occurrence. The window
-- runs past every booking, entry and series start by a week, after which the
-- weekly pattern only repeats, so the check is exact.
create function public.tutor_lesson_conflict(p_tutor uuid, p_series uuid, p_day date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select (now() at time zone 'Asia/Jerusalem')::date as d0,
           greatest(
             (now() at time zone 'Asia/Jerusalem')::date,
             (select max((b.starts_at at time zone 'Asia/Jerusalem')::date)
                from public.bookings b
                where b.tutor_id = p_tutor and b.status in ('pending', 'confirmed')),
             (select max(greatest(e.occurrence_day, (e.moved_to at time zone 'Asia/Jerusalem')::date))
                from public.tutor_lesson_entries e
                where e.tutor_id = p_tutor),
             (select max(se.first_day) from public.tutor_lesson_series se where se.tutor_id = p_tutor)
           ) + 8 as d1
  ),
  occ as materialized (
    select o.*
    from bounds
    cross join lateral public.tutor_series_occurrences(p_tutor, bounds.d0 - 1, bounds.d1) o
    where o.ends_at > now()
  ),
  mine as (
    select * from occ
    where occ.series_id = p_series and (p_day is null or occ.occurrence_day = p_day)
  )
  select exists (
    select 1 from mine m
    join occ o
      on (o.series_id, o.occurrence_day) <> (m.series_id, m.occurrence_day)
     and o.blocked && m.blocked
  ) or exists (
    select 1 from mine m
    join public.bookings b
      on b.tutor_id = p_tutor
     and b.status in ('pending', 'confirmed')
     and b.blocked && m.blocked
  );
$$;

-- Slots: free_slots_at as in 0003, plus occurrences as busy time ------------

create or replace function public.free_slots_at(p_tutor uuid, p_lesson_type uuid, p_day date, p_now timestamptz)
returns setof timestamptz
language sql
stable
set search_path = ''
as $$
  with t as (
    select tu.buffer_min, tu.min_notice_hours, lt.minutes
    from public.tutors tu
    join public.lesson_types lt on lt.tutor_id = tu.id and lt.id = p_lesson_type
    where tu.id = p_tutor
      and tu.status = 'approved'
      and p_day >= (p_now at time zone 'Asia/Jerusalem')::date
      and p_day < (p_now at time zone 'Asia/Jerusalem')::date + tu.horizon_days
      and not exists (
        select 1 from public.time_off o
        where o.tutor_id = p_tutor and p_day between o.first_day and o.last_day
      )
  ),
  candidates as (
    select (p_day + make_interval(mins => m)) at time zone 'Asia/Jerusalem' as starts_at,
           t.minutes, t.buffer_min, t.min_notice_hours
    from t
    join public.availability_rules r
      on r.tutor_id = p_tutor and r.weekday = extract(dow from p_day)
    cross join lateral generate_series(r.start_min, r.end_min - t.minutes, 15) as m
  ),
  occ as materialized (
    select o.blocked
    from public.tutor_series_occurrences(p_tutor, p_day - 1, p_day + 1) o
    where exists (select 1 from t)
  )
  select c.starts_at
  from candidates c
  where c.starts_at >= p_now + make_interval(hours => c.min_notice_hours)
    and not exists (
      select 1 from public.bookings b
      where b.tutor_id = p_tutor
        and b.status in ('pending', 'confirmed')
        and b.blocked && tstzrange(c.starts_at, c.starts_at + make_interval(mins => c.minutes + c.buffer_min))
    )
    and not exists (
      select 1 from occ
      where occ.blocked && tstzrange(c.starts_at, c.starts_at + make_interval(mins => c.minutes + c.buffer_min))
    )
  order by c.starts_at;
$$;

-- tutor_busy as in 0036, plus occurrences; ranges only, never who.
create or replace function public.tutor_busy(p_tutor uuid, p_from timestamptz, p_to timestamptz)
returns table (busy_from timestamptz, busy_to timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with visible as (
    select t.id
    from public.tutors t
    where t.id = p_tutor
      and (
        (t.status = 'approved' and (not t.is_test or public.test_tutors_visible() or public.caller_is_throwaway_test()))
        or t.id = (select auth.uid())
        or public.is_admin()
      )
      and p_to - p_from <= interval '62 days'
  )
  select lower(b.blocked), upper(b.blocked)
  from public.bookings b
  join visible v on v.id = b.tutor_id
  where b.status in ('pending', 'confirmed')
    and b.blocked && tstzrange(p_from, p_to)
  union all
  select lower(o.blocked), upper(o.blocked)
  from visible v
  cross join lateral public.tutor_series_occurrences(
    v.id,
    (p_from at time zone 'Asia/Jerusalem')::date - 1,
    (p_to at time zone 'Asia/Jerusalem')::date
  ) o
  where o.blocked && tstzrange(p_from, p_to)
  order by 1, 2;
$$;

-- Series RPCs --------------------------------------------------------------

-- Locks the caller's tutor row; refuses callers without the tutor role.
create function public.lock_own_tutor()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public.is_tutor() then
    raise exception 'only tutors can change lessons' using errcode = '42501';
  end if;
  perform 1 from public.tutors where id = v_uid for no key update;
  if not found then
    raise exception 'only tutors can change lessons' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- Adds a weekly lesson (p_id null) or changes one. A series that already had
-- lessons ends yesterday and a new one starts today (or at p_first_day if
-- later), so past lessons keep their time; future entries that still match
-- move to the new series. Refuses overlaps with 'lesson conflict'.
create function public.save_lesson_series(
  p_id uuid,
  p_student uuid,
  p_weekday integer,
  p_start_min integer,
  p_minutes integer,
  p_lesson_type uuid,
  p_first_day date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.lock_own_tutor();
  v_today date := (now() at time zone 'Asia/Jerusalem')::date;
  v_old public.tutor_lesson_series;
  v_id uuid;
  v_start date;
begin
  if p_weekday is null or p_weekday not between 0 and 6
     or p_start_min is null or p_start_min < 360 or p_start_min % 15 <> 0
     or p_minutes is null or p_minutes not in (30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180)
     or p_start_min + p_minutes > 1440
     or p_first_day is null or p_first_day not between v_today - 366 and v_today + 366 then
    raise exception 'invalid lesson' using errcode = '22023';
  end if;
  perform 1 from public.tutor_students st
  where st.id = p_student and st.tutor_id = v_uid and st.active
  for key share;
  if not found then
    raise exception 'student not found' using errcode = 'P0002';
  end if;
  if p_lesson_type is not null
     and not exists (select 1 from public.lesson_types lt where lt.id = p_lesson_type and lt.tutor_id = v_uid) then
    raise exception 'lesson type not found' using errcode = 'P0002';
  end if;

  if p_id is null then
    insert into public.tutor_lesson_series
      (tutor_id, tutor_student_id, weekday, start_min, minutes, lesson_type_id, first_day)
    values (v_uid, p_student, p_weekday, p_start_min, p_minutes, p_lesson_type, p_first_day)
    returning id into v_id;
  else
    select * into v_old from public.tutor_lesson_series
    where id = p_id and tutor_id = v_uid and tutor_student_id = p_student
    for update;
    if not found then
      raise exception 'series not found' using errcode = 'P0002';
    end if;
    if v_old.last_day is not null and v_old.last_day < v_today then
      raise exception 'series ended' using errcode = '22023';
    end if;
    if v_old.first_day >= v_today then
      -- No lesson yet: change it in place.
      if v_old.last_day is not null and v_old.last_day < p_first_day then
        raise exception 'invalid lesson' using errcode = '22023';
      end if;
      delete from public.tutor_lesson_entries e
      where e.series_id = p_id
        and (extract(dow from e.occurrence_day) <> p_weekday or e.occurrence_day < p_first_day);
      update public.tutor_lesson_series
      set weekday = p_weekday, start_min = p_start_min, minutes = p_minutes,
          lesson_type_id = p_lesson_type, first_day = p_first_day
      where id = p_id;
      v_id := p_id;
    else
      v_start := greatest(p_first_day, v_today);
      if v_old.last_day is not null and v_old.last_day < v_start then
        raise exception 'invalid lesson' using errcode = '22023';
      end if;
      insert into public.tutor_lesson_series
        (tutor_id, tutor_student_id, weekday, start_min, minutes, lesson_type_id, first_day, last_day)
      values (v_uid, p_student, p_weekday, p_start_min, p_minutes, p_lesson_type, v_start, v_old.last_day)
      returning id into v_id;
      update public.tutor_lesson_entries e
      set series_id = v_id
      where e.series_id = p_id
        and e.occurrence_day >= v_start
        and extract(dow from e.occurrence_day) = p_weekday;
      delete from public.tutor_lesson_entries e
      where e.series_id = p_id and e.occurrence_day >= v_today;
      update public.tutor_lesson_series set last_day = v_today - 1 where id = p_id;
    end if;
  end if;

  if public.tutor_lesson_conflict(v_uid, v_id, null) then
    raise exception 'lesson conflict' using errcode = '22023';
  end if;
  return v_id;
end;
$$;

-- Ends a series after p_last_day (yesterday at the earliest); a series that
-- would have no lesson left is deleted. Later entries go with it.
create function public.end_lesson_series(p_id uuid, p_last_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.lock_own_tutor();
  v_today date := (now() at time zone 'Asia/Jerusalem')::date;
  v_old public.tutor_lesson_series;
begin
  if p_last_day is null or p_last_day < v_today - 1 then
    raise exception 'invalid lesson' using errcode = '22023';
  end if;
  perform 1 from public.tutor_students st
  join public.tutor_lesson_series se on se.tutor_student_id = st.id
  where se.id = p_id and st.tutor_id = v_uid
  for key share of st;
  select * into v_old from public.tutor_lesson_series
  where id = p_id and tutor_id = v_uid
  for update;
  if not found then
    raise exception 'series not found' using errcode = 'P0002';
  end if;
  if p_last_day < v_old.first_day then
    delete from public.tutor_lesson_series where id = p_id;
    return;
  end if;
  delete from public.tutor_lesson_entries e where e.series_id = p_id and e.occurrence_day > p_last_day;
  update public.tutor_lesson_series set last_day = p_last_day where id = p_id;
  if v_old.last_day is null or p_last_day > v_old.last_day then
    if public.tutor_lesson_conflict(v_uid, p_id, null) then
      raise exception 'lesson conflict' using errcode = '22023';
    end if;
  end if;
end;
$$;

-- Cancels one occurrence, moves it (p_moved_to), or restores it (neither).
-- Moving or restoring refuses overlaps with 'lesson conflict'.
create function public.set_series_occurrence(
  p_series uuid,
  p_day date,
  p_cancelled boolean,
  p_moved_to timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.lock_own_tutor();
  v_today date := (now() at time zone 'Asia/Jerusalem')::date;
  v_series public.tutor_lesson_series;
  v_local timestamp;
  v_min integer;
begin
  if p_cancelled is null or p_day is null or (p_cancelled and p_moved_to is not null) then
    raise exception 'invalid lesson' using errcode = '22023';
  end if;
  perform 1 from public.tutor_students st
  join public.tutor_lesson_series se on se.tutor_student_id = st.id
  where se.id = p_series and st.tutor_id = v_uid
  for key share of st;
  select * into v_series from public.tutor_lesson_series
  where id = p_series and tutor_id = v_uid
  for update;
  if not found then
    raise exception 'series not found' using errcode = 'P0002';
  end if;
  if p_moved_to is not null then
    v_local := p_moved_to at time zone 'Asia/Jerusalem';
    v_min := extract(hour from v_local)::integer * 60 + extract(minute from v_local)::integer;
    if p_moved_to <= now()
       or v_local::date > v_today + 366
       or extract(epoch from p_moved_to)::bigint % 900 <> 0
       or v_min < 360
       or v_min + v_series.minutes > 1440 then
      raise exception 'invalid lesson' using errcode = '22023';
    end if;
  end if;

  insert into public.tutor_lesson_entries (tutor_id, series_id, occurrence_day, cancelled, moved_to)
  values (v_uid, p_series, p_day, p_cancelled, p_moved_to)
  on conflict (series_id, occurrence_day)
  do update set cancelled = excluded.cancelled, moved_to = excluded.moved_to;

  if not p_cancelled and public.tutor_lesson_conflict(v_uid, p_series, p_day) then
    raise exception 'lesson conflict' using errcode = '22023';
  end if;
end;
$$;

-- Bringing a former student back must not put lessons on top of bookings or
-- other lessons made in the meantime.
create function public.tutor_students_check_reactivate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_series uuid;
begin
  perform 1 from public.tutors where id = new.tutor_id for no key update;
  for v_series in select se.id from public.tutor_lesson_series se where se.tutor_student_id = new.id loop
    if public.tutor_lesson_conflict(new.tutor_id, v_series, null) then
      raise exception 'lesson conflict' using errcode = '22023';
    end if;
  end loop;
  return null;
end;
$$;

create trigger tutor_students_check_reactivate
  after update of active on public.tutor_students
  for each row
  when (new.active and not old.active)
  execute function public.tutor_students_check_reactivate();

-- Function privileges ------------------------------------------------------

revoke all on function public.tutor_lesson_entries_check() from public, anon, authenticated;
revoke all on function public.tutor_students_check_reactivate() from public, anon, authenticated;
revoke all on function public.tutor_series_occurrences(uuid, date, date) from public, anon, authenticated;
revoke all on function public.tutor_lesson_conflict(uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.lock_own_tutor() from public, anon, authenticated;
revoke all on function public.save_lesson_series(uuid, uuid, integer, integer, integer, uuid, date) from public, anon;
revoke all on function public.end_lesson_series(uuid, date) from public, anon;
revoke all on function public.set_series_occurrence(uuid, date, boolean, timestamptz) from public, anon;
grant execute on function public.save_lesson_series(uuid, uuid, integer, integer, integer, uuid, date) to authenticated;
grant execute on function public.end_lesson_series(uuid, date) to authenticated;
grant execute on function public.set_series_occurrence(uuid, date, boolean, timestamptz) to authenticated;
-- free_slots_at is not security definer, and service_role calls it directly.
grant execute on function public.tutor_series_occurrences(uuid, date, date) to service_role;
