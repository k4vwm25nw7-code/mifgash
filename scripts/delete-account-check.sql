-- Rollback-only check of delete_my_account (see AGENTS.md). Run before applying 0020:
--   (echo "begin;"; cat supabase/migrations/0020_delete_account.sql; cat scripts/delete-account-check.sql; echo "rollback;") > /tmp/check.sql
-- and post /tmp/check.sql to the Management API database/query endpoint. HTTP 201 = every assertion held.

do $$
declare
  v_can_null_student boolean;
  v_can_null_tutor boolean;
  v_anon_exec boolean;
  v_has_orphan_trigger boolean;
begin
  select is_nullable = 'YES' into v_can_null_student
  from information_schema.columns
  where table_schema = 'public' and table_name = 'bookings' and column_name = 'student_profile_id';
  select is_nullable = 'YES' into v_can_null_tutor
  from information_schema.columns
  where table_schema = 'public' and table_name = 'bookings' and column_name = 'tutor_id';
  if not v_can_null_student or not v_can_null_tutor then
    raise exception 'bookings party columns are not nullable';
  end if;

  select has_function_privilege('anon', 'public.delete_my_account()', 'execute') into v_anon_exec;
  if v_anon_exec then
    raise exception 'anon may execute delete_my_account';
  end if;

  select exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'bookings' and t.tgname = 'bookings_drop_orphan'
  ) into v_has_orphan_trigger;
  if not v_has_orphan_trigger then
    raise exception 'bookings_drop_orphan trigger is missing';
  end if;
end;
$$;

-- Solo student delete_my_account removes auth, profile and family.
do $$
declare
  v_uid uuid := gen_random_uuid();
  v_email text := 'rollback-delete-' || v_uid::text || '@example.com';
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000',
    v_uid,
    'authenticated',
    'authenticated',
    v_email,
    extensions.crypt('x', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  );

  perform set_config('request.jwt.claims', json_build_object('sub', v_uid::text, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.delete_my_account();
  reset role;

  if exists (select 1 from public.profiles p where p.id = v_uid) then
    raise exception 'profile survived delete_my_account';
  end if;
  if exists (select 1 from auth.users u where u.id = v_uid) then
    raise exception 'auth user survived delete_my_account';
  end if;
end;
$$;

-- (c) Only the tutor deleted: booking row kept with tutor_id null.
do $$
declare
  v_student uuid := gen_random_uuid();
  v_tutor uuid := gen_random_uuid();
  v_profile uuid;
  v_lt uuid;
  v_booking uuid;
  v_start timestamptz := now() + interval '10 days';
  v_end timestamptz := v_start + interval '60 minutes';
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values
  (
    '00000000-0000-0000-0000-000000000000', v_student, 'authenticated', 'authenticated',
    'rollback-one-s-' || v_student::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000000', v_tutor, 'authenticated', 'authenticated',
    'rollback-one-t-' || v_tutor::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );

  select sp.id into v_profile
  from public.student_profiles sp
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = v_student
  limit 1;

  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status
  ) values (
    v_tutor, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 120, 'pending'
  );
  insert into public.tutor_private (tutor_id, payment_url)
  values (v_tutor, 'https://payboxapp.com/test');
  update public.tutors set status = 'approved' where id = v_tutor;

  insert into public.lesson_types (tutor_id, name, minutes, price_ils)
  values (v_tutor, 'שיעור', 60, 120)
  returning id into v_lt;

  insert into public.bookings (
    tutor_id, student_profile_id, booked_by, lesson_type_id,
    starts_at, ends_at, blocked, note, status, student_name, booked_by_name, cancel_window_hours
  ) values (
    v_tutor, v_profile, v_student, v_lt,
    v_start, v_end, tstzrange(v_start, v_end, '[)'), '', 'confirmed',
    'תלמיד', '', 24
  )
  returning id into v_booking;

  delete from auth.users where id = v_tutor;

  if not exists (select 1 from public.bookings b where b.id = v_booking) then
    raise exception 'booking dropped when only tutor deleted';
  end if;
  if not exists (
    select 1 from public.bookings b
    where b.id = v_booking and b.tutor_id is null and b.student_profile_id = v_profile
  ) then
    raise exception 'one-sided tutor delete: expected null tutor_id and kept student_profile_id';
  end if;
end;
$$;

-- (a) Student family removed first, then tutor; lesson_type_id still set until both sides are gone.
do $$
declare
  v_student uuid := gen_random_uuid();
  v_tutor uuid := gen_random_uuid();
  v_profile uuid;
  v_lt uuid;
  v_booking uuid;
  v_start timestamptz := now() + interval '12 days';
  v_end timestamptz := v_start + interval '60 minutes';
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values
  (
    '00000000-0000-0000-0000-000000000000', v_student, 'authenticated', 'authenticated',
    'rollback-a-s-' || v_student::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000000', v_tutor, 'authenticated', 'authenticated',
    'rollback-a-t-' || v_tutor::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );

  select sp.id into v_profile
  from public.student_profiles sp
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = v_student
  limit 1;

  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status
  ) values (
    v_tutor, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 120, 'pending'
  );
  insert into public.tutor_private (tutor_id, payment_url)
  values (v_tutor, 'https://payboxapp.com/test');
  update public.tutors set status = 'approved' where id = v_tutor;

  insert into public.lesson_types (tutor_id, name, minutes, price_ils)
  values (v_tutor, 'שיעור', 60, 120)
  returning id into v_lt;

  insert into public.bookings (
    tutor_id, student_profile_id, booked_by, lesson_type_id,
    starts_at, ends_at, blocked, note, status, student_name, booked_by_name, cancel_window_hours
  ) values (
    v_tutor, v_profile, v_student, v_lt,
    v_start, v_end, tstzrange(v_start, v_end, '[)'), '', 'confirmed',
    'תלמיד', '', 24
  )
  returning id into v_booking;

  perform set_config('request.jwt.claims', json_build_object('sub', v_student::text, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.delete_my_account();
  reset role;

  if not exists (
    select 1 from public.bookings b
    where b.id = v_booking
      and b.student_profile_id is null
      and b.tutor_id = v_tutor
      and b.lesson_type_id = v_lt
      and b.status = 'cancelled'
      and b.student_name = 'תלמיד/ה'
      and b.booked_by_name = ''
      and b.note = ''
  ) then
    raise exception 'after student delete: expected cancelled anonymized booking with tutor + lesson_type';
  end if;

  delete from auth.users where id = v_tutor;
  if exists (select 1 from public.bookings b where b.id = v_booking) then
    raise exception 'orphan booking survived student-first then tutor delete';
  end if;
end;
$$;

-- (b) Tutor deleted first, then student family removed.
do $$
declare
  v_student uuid := gen_random_uuid();
  v_tutor uuid := gen_random_uuid();
  v_profile uuid;
  v_lt uuid;
  v_booking uuid;
  v_start timestamptz := now() + interval '11 days';
  v_end timestamptz := v_start + interval '60 minutes';
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values
  (
    '00000000-0000-0000-0000-000000000000', v_student, 'authenticated', 'authenticated',
    'rollback-b-s-' || v_student::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000000', v_tutor, 'authenticated', 'authenticated',
    'rollback-b-t-' || v_tutor::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );

  select sp.id into v_profile
  from public.student_profiles sp
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = v_student
  limit 1;

  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status
  ) values (
    v_tutor, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 120, 'pending'
  );
  insert into public.tutor_private (tutor_id, payment_url)
  values (v_tutor, 'https://payboxapp.com/test');
  update public.tutors set status = 'approved' where id = v_tutor;

  insert into public.lesson_types (tutor_id, name, minutes, price_ils)
  values (v_tutor, 'שיעור', 60, 120)
  returning id into v_lt;

  insert into public.bookings (
    tutor_id, student_profile_id, booked_by, lesson_type_id,
    starts_at, ends_at, blocked, note, status, student_name, booked_by_name, cancel_window_hours
  ) values (
    v_tutor, v_profile, v_student, v_lt,
    v_start, v_end, tstzrange(v_start, v_end, '[)'), '', 'confirmed',
    'תלמיד', '', 24
  )
  returning id into v_booking;

  delete from auth.users where id = v_tutor;
  if not exists (
    select 1 from public.bookings b
    where b.id = v_booking and b.tutor_id is null and b.student_profile_id = v_profile
  ) then
    raise exception 'after tutor delete: expected null tutor_id with student still set';
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_student::text, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.delete_my_account();
  reset role;

  if exists (select 1 from public.bookings b where b.id = v_booking) then
    raise exception 'orphan booking survived tutor-first then student delete';
  end if;
end;
$$;

-- Tutor delete_my_account: cancel upcoming lesson and null tutor_id on bookings.
do $$
declare
  v_student uuid := gen_random_uuid();
  v_tutor uuid := gen_random_uuid();
  v_profile uuid;
  v_lt uuid;
  v_booking uuid;
  v_start timestamptz := now() + interval '9 days';
  v_end timestamptz := v_start + interval '60 minutes';
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values
  (
    '00000000-0000-0000-0000-000000000000', v_student, 'authenticated', 'authenticated',
    'rollback-tutor-s-' || v_student::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000000', v_tutor, 'authenticated', 'authenticated',
    'rollback-tutor-t-' || v_tutor::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );

  select sp.id into v_profile
  from public.student_profiles sp
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = v_student
  limit 1;

  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status
  ) values (
    v_tutor, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 120, 'pending'
  );
  insert into public.tutor_private (tutor_id, payment_url)
  values (v_tutor, 'https://payboxapp.com/test');
  update public.tutors set status = 'approved' where id = v_tutor;

  insert into public.lesson_types (tutor_id, name, minutes, price_ils)
  values (v_tutor, 'שיעור', 60, 120)
  returning id into v_lt;

  insert into public.bookings (
    tutor_id, student_profile_id, booked_by, lesson_type_id,
    starts_at, ends_at, blocked, note, status, student_name, booked_by_name, cancel_window_hours
  ) values (
    v_tutor, v_profile, v_student, v_lt,
    v_start, v_end, tstzrange(v_start, v_end, '[)'), '', 'confirmed',
    'תלמיד', '', 24
  )
  returning id into v_booking;

  perform set_config('request.jwt.claims', json_build_object('sub', v_tutor::text, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.delete_my_account();
  reset role;

  if not exists (
    select 1 from public.bookings b
    where b.id = v_booking
      and b.tutor_id is null
      and b.student_profile_id = v_profile
      and b.status = 'cancelled'
  ) then
    raise exception 'tutor delete_my_account: expected cancelled booking with null tutor_id';
  end if;
  if exists (select 1 from auth.users u where u.id = v_tutor) then
    raise exception 'tutor auth user survived delete_my_account';
  end if;
end;
$$;