-- Rollback-only check that one statement may delete a tutor together with the
-- student side of its bookings and reviews (cleanup_stale_test_users,
-- delete_my_account; see AGENTS.md). Before the deferred-FK migration it fails
-- with 23503 on a bookings/reviews FK. Run:
--   (echo "begin;"; cat supabase/migrations/0029_defer_booking_review_fks.sql; cat scripts/cleanup-fk-check.sql; echo "rollback;") > /tmp/check.sql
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
    'rollback-cleanup-fk-' || p_tag || '-' || v_uid::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
  return v_uid;
end;
$$;

-- Makes the login an approved tutor with one lesson type; returns the lesson type id.
create function pg_temp.check_tutor(p_tutor uuid)
returns uuid
language plpgsql
as $$
declare
  v_lt uuid;
begin
  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status
  ) values (
    p_tutor, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 120, 'pending'
  );
  insert into public.tutor_private (tutor_id, payment_url) values (p_tutor, 'https://payboxapp.com/test');
  update public.tutors set status = 'approved' where id = p_tutor;
  insert into public.lesson_types (tutor_id, name, minutes, price_ils)
  values (p_tutor, 'שיעור', 60, 120)
  returning id into v_lt;
  return v_lt;
end;
$$;

-- The first student profile of the login's family.
create function pg_temp.check_profile(p_uid uuid)
returns uuid
language sql
as $$
  select sp.id
  from public.student_profiles sp
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = p_uid
  limit 1;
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
         '', 'confirmed', 'תלמיד', '', 24
  from public.lesson_types lt where lt.id = p_lt
  returning id into v_id;
  return v_id;
end;
$$;

create function pg_temp.check_review(p_tutor uuid, p_student uuid)
returns uuid
language plpgsql
as $$
declare
  v_id uuid;
begin
  insert into public.reviews (tutor_id, student_id, student_profile_id, rating, body, student_first_name)
  values (p_tutor, p_student, pg_temp.check_profile(p_student), 5, '', 'תלמיד')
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

-- (a) A tutor and two students with bookings between them, deleted in one statement.
do $$
declare
  v_tutor uuid := pg_temp.check_user('a-t');
  v_s1 uuid := pg_temp.check_user('a-s1');
  v_s2 uuid := pg_temp.check_user('a-s2');
  v_lt uuid := pg_temp.check_tutor(v_tutor);
  v_b1 uuid := pg_temp.check_booking(v_lt, pg_temp.check_profile(v_s1), v_s1, 10);
  v_b2 uuid := pg_temp.check_booking(v_lt, pg_temp.check_profile(v_s2), v_s2, 11);
begin
  delete from auth.users where id in (v_tutor, v_s1, v_s2);

  if exists (select 1 from auth.users u where u.id in (v_tutor, v_s1, v_s2)) then
    raise exception '(a) a deleted user survived';
  end if;
  if exists (
    select 1 from public.bookings b
    where b.id in (v_b1, v_b2) and (b.tutor_id is not null or b.student_profile_id is not null)
  ) then
    raise exception '(a) a booking still has a party';
  end if;
  if exists (select 1 from public.bookings b where b.id in (v_b1, v_b2)) then
    raise exception '(a) orphan booking survived';
  end if;
end;
$$;

-- (b) A tutor and a student with a review of that tutor, deleted in one statement.
do $$
declare
  v_tutor uuid := pg_temp.check_user('b-t');
  v_student uuid := pg_temp.check_user('b-s');
  v_lt uuid := pg_temp.check_tutor(v_tutor);
  v_review uuid := pg_temp.check_review(v_tutor, v_student);
begin
  delete from auth.users where id in (v_tutor, v_student);

  if exists (select 1 from auth.users u where u.id in (v_tutor, v_student)) then
    raise exception '(b) a deleted user survived';
  end if;
  if exists (select 1 from public.reviews r where r.id = v_review) then
    raise exception '(b) review of the deleted tutor survived';
  end if;
end;
$$;

-- (c) A tutor, last login of its family, whose family profile has a lesson with
-- that tutor (booker gone), deletes its account.
do $$
declare
  v_tutor uuid := pg_temp.check_user('c-t');
  v_lt uuid := pg_temp.check_tutor(v_tutor);
  v_booking uuid := pg_temp.check_booking(v_lt, pg_temp.check_profile(v_tutor), null, 12);
begin
  perform pg_temp.as_user(v_tutor);
  set local role authenticated;
  perform public.delete_my_account();
  reset role;

  if exists (select 1 from auth.users u where u.id = v_tutor) then
    raise exception '(c) tutor auth user survived delete_my_account';
  end if;
  if exists (select 1 from public.bookings b where b.id = v_booking) then
    raise exception '(c) booking without parties survived';
  end if;
end;
$$;

-- (d) A student deletes its account: the tutor keeps the lesson and the review,
-- with the student side nulled.
do $$
declare
  v_tutor uuid := pg_temp.check_user('d-t');
  v_student uuid := pg_temp.check_user('d-s');
  v_lt uuid := pg_temp.check_tutor(v_tutor);
  v_booking uuid := pg_temp.check_booking(v_lt, pg_temp.check_profile(v_student), v_student, 13);
  v_review uuid := pg_temp.check_review(v_tutor, v_student);
begin
  perform pg_temp.as_user(v_student);
  set local role authenticated;
  perform public.delete_my_account();
  reset role;

  if not exists (
    select 1 from public.bookings b
    where b.id = v_booking and b.tutor_id = v_tutor and b.student_profile_id is null and b.lesson_type_id = v_lt
  ) then
    raise exception '(d) tutor lost the booking or student_profile_id is not null';
  end if;
  if not exists (
    select 1 from public.reviews r
    where r.id = v_review and r.tutor_id = v_tutor
      and r.student_profile_id is null and r.student_id is null and r.student_first_name = 'תלמיד/ה'
  ) then
    raise exception '(d) review was not kept anonymized';
  end if;
end;
$$;

-- (f) Evaluate every deferred FK check now, inside the transaction.
set constraints all immediate;

-- (e) The seven FKs are deferrable, initially deferred, with unchanged targets and actions.
do $$
declare
  v_bad text;
begin
  select string_agg(e.name, ', ') into v_bad
  from (values
    ('public.bookings', 'bookings_tutor_id_fkey', 'public.tutors', 'n'),
    ('public.bookings', 'bookings_student_profile_id_fkey', 'public.student_profiles', 'n'),
    ('public.bookings', 'bookings_booked_by_fkey', 'public.profiles', 'n'),
    ('public.bookings', 'bookings_lesson_type_id_fkey', 'public.lesson_types', 'n'),
    ('public.reviews', 'reviews_tutor_id_fkey', 'public.tutors', 'c'),
    ('public.reviews', 'reviews_student_profile_id_fkey', 'public.student_profiles', 'n'),
    ('public.reviews', 'reviews_student_id_fkey', 'public.profiles', 'n')
  ) as e(tbl, name, ref, del)
  where not exists (
    select 1 from pg_constraint c
    where c.conrelid = e.tbl::regclass and c.conname = e.name and c.contype = 'f'
      and c.confrelid = e.ref::regclass and c.confdeltype = e.del
      and c.condeferrable and c.condeferred
  );
  if v_bad is not null then
    raise exception '(e) not deferrable initially deferred or changed: %', v_bad;
  end if;
end;
$$;
