-- Rollback-only check that demo tutors are not bookable (see AGENTS.md). Run before or after applying 0045:
--   (echo "begin;"; cat supabase/migrations/0045_demo_tutors_not_bookable.sql; cat scripts/demo-not-bookable-check.sql; echo "rollback;") > /tmp/check.sql
-- and post /tmp/check.sql to the Management API database/query endpoint. HTTP 201 = every assertion held.
-- Uses its own throwaway tutor marked is_demo inside the transaction; real demo tutors are not touched.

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
    'rollback-demo-' || p_tag || '-' || v_uid::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
  return v_uid;
end;
$$;

-- An approved tutor (open 06:00-24:00 every day, no notice) with one lesson type; returns the lesson type id.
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

create function pg_temp.as_user(p_uid uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid::text, 'role', 'authenticated')::text, true);
$$;

do $$
declare
  v_student uuid := pg_temp.check_user('s');
  v_profile uuid;
  v_lt uuid := pg_temp.check_tutor();
  v_tutor uuid;
  v_day date := (now() at time zone 'Asia/Jerusalem')::date + 14;
  v_start timestamptz := (v_day + time '10:00') at time zone 'Asia/Jerusalem';
  v_booking uuid;
  v_before bigint;
  v_failed boolean;
begin
  select lt.tutor_id into v_tutor from public.lesson_types lt where lt.id = v_lt;
  select sp.id into v_profile
  from public.student_profiles sp
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = v_student;

  -- An existing booking made before the tutor became a demo.
  perform pg_temp.as_user(v_student);
  set local role authenticated;
  select b.booking_id into v_booking from public.book_slot(v_lt, v_start, '') b;
  reset role;
  update public.tutors set is_demo = true where id = v_tutor;
  select count(*) into v_before from public.bookings where tutor_id = v_tutor;

  -- book_slot on a free slot of the demo tutor.
  v_failed := false;
  begin
    perform pg_temp.as_user(v_student);
    set local role authenticated;
    perform public.book_slot(v_lt, v_start + interval '3 hours', '');
  exception when sqlstate '22023' then
    if sqlerrm <> 'demo tutor' then raise; end if;
    v_failed := true;
  end;
  reset role;
  if not v_failed then
    raise exception 'book_slot booked a demo tutor';
  end if;

  -- reschedule_booking onto a free slot of the demo tutor.
  v_failed := false;
  begin
    perform pg_temp.as_user(v_student);
    set local role authenticated;
    perform public.reschedule_booking(v_booking, v_start + interval '5 hours');
  exception when sqlstate '22023' then
    if sqlerrm <> 'demo tutor' then raise; end if;
    v_failed := true;
  end;
  reset role;
  if not v_failed then
    raise exception 'reschedule_booking created a booking on a demo tutor';
  end if;

  if (select count(*) from public.bookings where tutor_id = v_tutor) <> v_before then
    raise exception 'a booking row was created for the demo tutor';
  end if;
  if not exists (
    select 1 from public.bookings b
    where b.id = v_booking and b.status in ('pending', 'confirmed') and b.rescheduled_to is null
  ) then
    raise exception 'the failed reschedule changed the existing booking';
  end if;

  -- The existing booking can still be cancelled.
  perform pg_temp.as_user(v_student);
  set local role authenticated;
  perform public.set_booking_status(v_booking, 'cancelled');
  reset role;
  if (select status from public.bookings where id = v_booking) <> 'cancelled' then
    raise exception 'an existing demo booking could not be cancelled';
  end if;
end;
$$;
