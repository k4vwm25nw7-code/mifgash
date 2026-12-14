-- Rollback-only check of cancellation notices and cancel reasons (see AGENTS.md). Run before applying 0043 (0040 must be applied):
--   (echo "begin;"; cat supabase/migrations/0043_cancel_reason_tutor_rescheduled.sql; cat scripts/cancel-notices-check.sql; echo "rollback;") > /tmp/check.sql
-- and post /tmp/check.sql to the Management API database/query endpoint. HTTP 201 = every assertion held.

-- Throwaway auth user (handle_new_user gives it a family of one); rolled back.
create function pg_temp.check_user(p_tag text)
returns uuid
language plpgsql
as $$
declare
  v_uid uuid := gen_random_uuid();
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
    'rollback-cancel-' || p_tag || '-' || v_uid::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
  return v_uid;
end;
$$;

-- An approved tutor with one lesson type; returns the lesson type id.
create function pg_temp.check_tutor()
returns uuid
language plpgsql
as $$
declare
  v_tutor uuid := pg_temp.check_user('t');
  v_lt uuid;
begin
  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status,
    min_notice_hours, cancel_window_hours
  ) values (
    v_tutor, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 120, 'pending', 0, 0
  );
  insert into public.availability_rules (tutor_id, weekday, start_min, end_min)
  select v_tutor, d, 360, 1440 from generate_series(0, 6) as d;
  insert into public.tutor_private (tutor_id, payment_url) values (v_tutor, 'https://payboxapp.com/test');
  update public.tutors set status = 'approved' where id = v_tutor;
  insert into public.lesson_types (tutor_id, name, minutes, price_ils)
  values (v_tutor, 'שיעור', 60, 120)
  returning id into v_lt;
  return v_lt;
end;
$$;

create function pg_temp.check_booking(p_lt uuid, p_profile uuid, p_booked_by uuid, p_days int)
returns uuid
language plpgsql
as $$
declare
  v_start timestamptz := date_trunc('hour', now()) + make_interval(days => p_days);
  v_id uuid;
begin
  insert into public.bookings (
    tutor_id, student_profile_id, booked_by, lesson_type_id,
    starts_at, ends_at, blocked, note, status, student_name, booked_by_name, cancel_window_hours
  )
  select lt.tutor_id, p_profile, p_booked_by, lt.id,
         v_start, v_start + interval '60 minutes', tstzrange(v_start, v_start + interval '60 minutes', '[)'),
         '', 'pending', 'תלמיד', 'הורה', 24
  from public.lesson_types lt where lt.id = p_lt
  returning id into v_id;
  return v_id;
end;
$$;

create function pg_temp.as_user(p_uid uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid::text, 'role', 'authenticated')::text, true);
$$;

-- Schema: composite PK, channel check, _set_booking_status not callable by clients.
do $$
begin
  if not exists (
    select 1 from pg_constraint c
    where c.conrelid = 'public.tutor_cancel_emails'::regclass
      and c.contype = 'p'
      and pg_get_constraintdef(c.oid) like '%booking_id%'
      and pg_get_constraintdef(c.oid) like '%channel%'
  ) then
    raise exception 'tutor_cancel_emails primary key is not (booking_id, channel)';
  end if;
  if has_function_privilege('authenticated', 'public._set_booking_status(uuid, text, boolean)', 'execute') then
    raise exception 'authenticated may execute _set_booking_status';
  end if;
  if has_table_privilege('authenticated', 'public.tutor_cancel_emails', 'select')
     or has_table_privilege('anon', 'public.tutor_cancel_emails', 'select') then
    raise exception 'tutor_cancel_emails is readable by clients';
  end if;
end;
$$;

-- Student cancel: cancel_reason and one email row with channel email.
do $$
declare
  v_student uuid := pg_temp.check_user('s');
  v_profile uuid;
  v_lt uuid := pg_temp.check_tutor();
  v_booking uuid;
begin
  select sp.id into v_profile
  from public.student_profiles sp
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = v_student;
  v_booking := pg_temp.check_booking(v_lt, v_profile, v_student, 12);

  perform pg_temp.as_user(v_student);
  set local role authenticated;
  perform public.set_booking_status(v_booking, 'cancelled');
  reset role;

  if not exists (
    select 1 from public.bookings b
    where b.id = v_booking and b.status = 'cancelled' and b.cancel_reason = 'student_cancelled'
  ) then
    raise exception 'student cancel did not set cancel_reason';
  end if;
  if (select count(*) from public.tutor_cancel_emails e where e.booking_id = v_booking and e.channel = 'email') <> 1 then
    raise exception 'student cancel did not queue one tutor email';
  end if;
end;
$$;

-- Tutor cancel: cancel_reason = 'tutor_cancelled', no outbox row.
do $$
declare
  v_student uuid := pg_temp.check_user('st');
  v_tutor uuid;
  v_profile uuid;
  v_lt uuid;
  v_booking uuid;
begin
  v_lt := pg_temp.check_tutor();
  select t.id into v_tutor from public.lesson_types lt join public.tutors t on t.id = lt.tutor_id where lt.id = v_lt;
  select sp.id into v_profile
  from public.student_profiles sp
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = v_student;
  v_booking := pg_temp.check_booking(v_lt, v_profile, v_student, 13);

  perform pg_temp.as_user(v_tutor);
  set local role authenticated;
  perform public.set_booking_status(v_booking, 'cancelled');
  reset role;

  if not exists (
    select 1 from public.bookings b where b.id = v_booking and b.cancel_reason = 'tutor_cancelled'
  ) then
    raise exception 'tutor cancel did not set cancel_reason';
  end if;
  if exists (select 1 from public.tutor_cancel_emails e where e.booking_id = v_booking) then
    raise exception 'tutor cancel queued an email';
  end if;
end;
$$;

-- Reschedule: old booking cancelled with cancel_reason = 'rescheduled', no outbox row.
do $$
declare
  v_student uuid := pg_temp.check_user('r');
  v_profile uuid;
  v_lt uuid := pg_temp.check_tutor();
  v_booking uuid;
  v_new timestamptz;
begin
  select sp.id into v_profile
  from public.student_profiles sp
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = v_student;
  v_booking := pg_temp.check_booking(v_lt, v_profile, v_student, 14);
  select starts_at + interval '2 hours' into v_new from public.bookings where id = v_booking;

  perform pg_temp.as_user(v_student);
  set local role authenticated;
  perform public.reschedule_booking(v_booking, v_new);
  reset role;

  if not exists (
    select 1 from public.bookings b
    where b.id = v_booking and b.status = 'cancelled' and b.cancel_reason = 'rescheduled'
  ) then
    raise exception 'reschedule did not set cancel_reason on the old booking';
  end if;
  if exists (select 1 from public.tutor_cancel_emails e where e.booking_id = v_booking) then
    raise exception 'reschedule queued a tutor email';
  end if;
end;
$$;

-- delete_my_account still queues with channel email.
do $$
declare
  v_student uuid := pg_temp.check_user('d');
  v_profile uuid;
  v_lt uuid := pg_temp.check_tutor();
  v_booking uuid;
begin
  select sp.id into v_profile
  from public.student_profiles sp
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = v_student;
  v_booking := pg_temp.check_booking(v_lt, v_profile, v_student, 15);

  perform pg_temp.as_user(v_student);
  set local role authenticated;
  perform public.delete_my_account();
  reset role;

  if not exists (
    select 1 from public.bookings b
    where b.id = v_booking and b.status = 'cancelled' and b.cancel_reason = 'student_account_deleted'
  ) then
    raise exception 'delete_my_account did not set cancel_reason';
  end if;
  if (select count(*) from public.tutor_cancel_emails e where e.booking_id = v_booking and e.channel = 'email') <> 1 then
    raise exception 'delete_my_account did not queue one tutor email';
  end if;
end;
$$;