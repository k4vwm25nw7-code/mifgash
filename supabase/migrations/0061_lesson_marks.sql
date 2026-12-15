-- Optional end-of-lesson mark, private to the tutor: paid in cash, Bit or
-- PayBox, or a no-show. Unmarked stays the default (no row). The money still
-- moves outside the app. Nothing here is required.
--
-- App bookings: extend set_booking_paid. Bit and PayBox still land in
-- bookings.paid_via, which the family can read. Cash and no-show live only in
-- booking_lesson_marks, and that choice clears paid_via. The bookings status
-- machine and bookings_guard are untouched; authenticated still has no update
-- grant on bookings.
--
-- Regular lessons: a new table. tutor_lesson_entries policies are unchanged
-- (clients may still update only the note).

create table public.booking_lesson_marks (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  mark text not null constraint booking_lesson_marks_mark_check
    check (mark in ('cash', 'bit', 'paybox', 'no_show'))
);

create index booking_lesson_marks_tutor_idx on public.booking_lesson_marks (tutor_id);

alter table public.booking_lesson_marks enable row level security;

create policy booking_lesson_marks_select_own on public.booking_lesson_marks
  for select to authenticated
  using (tutor_id = (select auth.uid()));

revoke all on public.booking_lesson_marks from anon, authenticated;
grant select on public.booking_lesson_marks to authenticated;

create table public.tutor_lesson_marks (
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  series_id uuid not null,
  occurrence_day date not null,
  mark text not null constraint tutor_lesson_marks_mark_check
    check (mark in ('cash', 'bit', 'paybox', 'no_show')),
  primary key (series_id, occurrence_day),
  constraint tutor_lesson_marks_series_fkey foreign key (series_id, tutor_id)
    references public.tutor_lesson_series (id, tutor_id) on delete cascade
);

create index tutor_lesson_marks_tutor_idx on public.tutor_lesson_marks (tutor_id);

alter table public.tutor_lesson_marks enable row level security;

create policy tutor_lesson_marks_select_own on public.tutor_lesson_marks
  for select to authenticated
  using (tutor_id = (select auth.uid()));

revoke all on public.tutor_lesson_marks from anon, authenticated;
grant select on public.tutor_lesson_marks to authenticated;

-- Same contract as 0010, plus cash and no-show once the lesson has ended.
-- Locks the booking row only, so the tutor -> lesson type -> booking order holds.
create or replace function public.set_booking_paid(p_booking uuid, p_paid_via text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_booking public.bookings;
begin
  if p_paid_via is not null and p_paid_via not in ('bit', 'paybox', 'cash', 'no_show') then
    raise exception 'invalid payment method' using errcode = '22023';
  end if;
  select * into v_booking from public.bookings where id = p_booking for update;
  if not found or v_uid is null or v_booking.tutor_id <> v_uid then
    raise exception 'booking not found' using errcode = 'P0002';
  end if;
  if not public.is_tutor() then
    raise exception 'only a tutor can mark payments' using errcode = '42501';
  end if;
  if v_booking.status <> 'confirmed' then
    raise exception 'only a confirmed booking can be marked paid' using errcode = '22023';
  end if;
  if p_paid_via in ('cash', 'no_show') and v_booking.ends_at > now() then
    raise exception 'only a finished lesson can be marked' using errcode = '22023';
  end if;

  if p_paid_via is null then
    update public.bookings set paid_via = null where id = p_booking;
    delete from public.booking_lesson_marks where booking_id = p_booking;
  elsif p_paid_via in ('bit', 'paybox') then
    update public.bookings set paid_via = p_paid_via where id = p_booking;
    insert into public.booking_lesson_marks (booking_id, tutor_id, mark)
    values (p_booking, v_uid, p_paid_via)
    on conflict (booking_id) do update set tutor_id = excluded.tutor_id, mark = excluded.mark;
  else
    update public.bookings set paid_via = null where id = p_booking;
    insert into public.booking_lesson_marks (booking_id, tutor_id, mark)
    values (p_booking, v_uid, p_paid_via)
    on conflict (booking_id) do update set tutor_id = excluded.tutor_id, mark = excluded.mark;
  end if;
end;
$$;

revoke all on function public.set_booking_paid(uuid, text) from public, anon;
grant execute on function public.set_booking_paid(uuid, text) to authenticated;

-- Marks one past occurrence of the caller's series, or clears it (p_mark null).
-- Lock order matches the other series writes: tutor row, student row, series row.
-- Entries are only read, and their policies are not involved.
create function public.set_lesson_mark(p_series uuid, p_day date, p_mark text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_series public.tutor_lesson_series;
  v_entry public.tutor_lesson_entries;
  v_has_entry boolean := false;
  v_start timestamptz;
  v_ends timestamptz;
begin
  if p_mark is not null and p_mark not in ('cash', 'bit', 'paybox', 'no_show') then
    raise exception 'invalid lesson mark' using errcode = '22023';
  end if;
  if p_day is null then
    raise exception 'invalid lesson' using errcode = '22023';
  end if;

  v_uid := public.lock_own_tutor();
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

  if p_mark is null then
    delete from public.tutor_lesson_marks
    where series_id = p_series and occurrence_day = p_day and tutor_id = v_uid;
    return;
  end if;

  if extract(dow from p_day) <> v_series.weekday
     or p_day < v_series.first_day
     or (v_series.last_day is not null and p_day > v_series.last_day) then
    raise exception 'not an occurrence of the series' using errcode = '22023';
  end if;

  select * into v_entry from public.tutor_lesson_entries
  where series_id = p_series and occurrence_day = p_day;
  v_has_entry := found;
  if v_has_entry and v_entry.cancelled then
    raise exception 'cancelled lesson' using errcode = '22023';
  end if;
  if v_has_entry and v_entry.moved_to is not null then
    v_start := v_entry.moved_to;
  else
    if exists (
      select 1 from public.time_off o
      where o.tutor_id = v_uid and p_day between o.first_day and o.last_day
    ) then
      raise exception 'not an occurrence of the series' using errcode = '22023';
    end if;
    v_start := (p_day + make_interval(mins => v_series.start_min)) at time zone 'Asia/Jerusalem';
  end if;
  v_ends := v_start + make_interval(mins => v_series.minutes);
  if v_ends > now() then
    raise exception 'only a finished lesson can be marked' using errcode = '22023';
  end if;

  insert into public.tutor_lesson_marks (tutor_id, series_id, occurrence_day, mark)
  values (v_uid, p_series, p_day, p_mark)
  on conflict (series_id, occurrence_day) do update set mark = excluded.mark;
end;
$$;

revoke all on function public.set_lesson_mark(uuid, date, text) from public, anon;
grant execute on function public.set_lesson_mark(uuid, date, text) to authenticated;
