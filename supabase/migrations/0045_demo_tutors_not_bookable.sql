-- Demo tutors are not bookable. create_booking is the only booking insert
-- path (book_slot and reschedule_booking both call it), so one check there
-- covers new bookings and reschedules. Same as 0017 apart from reading
-- is_demo with the existing tutor-row lock and the check after it; existing
-- bookings on demo tutors are left as they are.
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
