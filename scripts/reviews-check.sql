-- Rollback-only check of 0025_reviews_per_student (see AGENTS.md). Applies
-- nothing permanently: run the migration and this script in ONE transaction
-- that ends in rollback, e.g. before applying 0025:
--   (echo "begin;"; cat supabase/migrations/0025_reviews_per_student.sql; cat scripts/reviews-check.sql; echo "rollback;") > /tmp/check.sql
-- and post /tmp/check.sql to the Management API database/query endpoint.
-- HTTP 201 = every assertion held; any failed assertion raises and aborts.
-- Throwaway users, tutors and bookings are created inside the transaction
-- (pg_temp helpers); roles are impersonated with set local role plus
-- request.jwt.claims.

create function pg_temp.mk_user(p_id uuid)
returns void
language sql
as $$
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated',
    'rollback-reviews-' || p_id::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
$$;

-- A tutor with private data and one lesson type; returns the lesson type id.
create function pg_temp.mk_tutor(p_id uuid, p_approved boolean)
returns uuid
language plpgsql
as $$
declare
  v_lt uuid;
begin
  perform pg_temp.mk_user(p_id);
  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status
  ) values (
    p_id, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 120, 'pending'
  );
  insert into public.tutor_private (tutor_id, payment_url) values (p_id, 'https://payboxapp.com/test');
  insert into public.lesson_types (tutor_id, name, minutes, price_ils)
  values (p_id, 'שיעור', 60, 120)
  returning id into v_lt;
  if p_approved then
    update public.tutors set status = 'approved' where id = p_id;
  end if;
  return v_lt;
end;
$$;

-- The family profile handle_new_user created for a login.
create function pg_temp.profile_of(p_user uuid)
returns uuid
language sql
as $$
  select sp.id
  from public.student_profiles sp
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = p_user
  limit 1;
$$;

-- A booking fixture as service_role (past rows allowed by bookings_guard).
create function pg_temp.mk_booking(
  p_tutor uuid, p_lt uuid, p_profile uuid, p_by uuid, p_start timestamptz, p_status text
)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  insert into public.bookings (
    tutor_id, student_profile_id, booked_by, lesson_type_id,
    starts_at, ends_at, blocked, note, status, student_name, booked_by_name, cancel_window_hours
  ) values (
    p_tutor, p_profile, p_by, p_lt,
    p_start, p_start + interval '60 minutes', tstzrange(p_start, p_start + interval '60 minutes', '[)'),
    '', p_status, 'תלמיד', '', 24
  );
end;
$$;

create function pg_temp.act_as(p_user uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user::text, 'role', 'authenticated')::text, true);
$$;

do $$
declare
  v_student uuid := gen_random_uuid();
  v_other uuid := gen_random_uuid();
  v_legacy uuid := gen_random_uuid();
  v_admin uuid := gen_random_uuid();
  v_tutor uuid := gen_random_uuid();
  v_pending uuid := gen_random_uuid();
  v_profile uuid;
  v_legacy_profile uuid;
  v_other_profile uuid;
  v_tutor_profile uuid;
  v_lt uuid;
  v_pending_lt uuid;
  v_id uuid;
  v_id2 uuid;
  v_rows integer;
  v_ids uuid[];
  v_approved uuid[];
  r record;
begin
  -- Fixtures (as the session role; no pg_temp helper runs while impersonating).
  perform pg_temp.mk_user(v_student);
  perform pg_temp.mk_user(v_other);
  perform pg_temp.mk_user(v_legacy);
  perform pg_temp.mk_user(v_admin);
  update public.profiles set role = 'admin' where id = v_admin;
  v_lt := pg_temp.mk_tutor(v_tutor, true);
  v_pending_lt := pg_temp.mk_tutor(v_pending, false);

  v_profile := pg_temp.profile_of(v_student);
  v_legacy_profile := pg_temp.profile_of(v_legacy);
  v_other_profile := pg_temp.profile_of(v_other);
  v_tutor_profile := pg_temp.profile_of(v_tutor);
  update public.student_profiles set name = 'נועה כהן' where id = v_profile;

  -- Ended confirmed lessons with the approved tutor; a future one and a
  -- cancelled one for the other student.
  perform pg_temp.mk_booking(v_tutor, v_lt, v_profile, v_student, now() - interval '3 days', 'confirmed');
  perform pg_temp.mk_booking(v_tutor, v_lt, v_legacy_profile, v_legacy, now() - interval '4 days', 'confirmed');
  perform pg_temp.mk_booking(v_tutor, v_lt, v_other_profile, v_other, now() + interval '5 days', 'confirmed');
  perform pg_temp.mk_booking(v_tutor, v_lt, v_other_profile, v_other, now() - interval '6 days', 'cancelled');

  -- Ineligible upserts -------------------------------------------------------
  perform pg_temp.act_as(v_other);
  begin
    set local role authenticated;
    perform public.upsert_review(v_other_profile, v_tutor, 5, 'x');
    raise exception 'future or cancelled lesson: upsert_review should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    set local role authenticated;
    perform public.upsert_review(v_profile, v_tutor, 5, 'x');
    raise exception 'another family: upsert_review should fail';
  exception when insufficient_privilege then null;
  end;

  perform pg_temp.act_as(v_student);
  begin
    set local role authenticated;
    perform public.upsert_review(v_profile, v_pending, 5, 'x');
    raise exception 'no booking: upsert_review should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    set local role authenticated;
    perform public.upsert_review(v_profile, v_tutor, 6, 'x');
    raise exception 'rating 6: upsert_review should fail';
  exception when invalid_parameter_value then null;
  end;
  begin
    set local role authenticated;
    perform public.upsert_review(v_profile, v_tutor, 5, repeat('א', 501));
    raise exception 'body over 500: upsert_review should fail';
  exception when invalid_parameter_value then null;
  end;

  perform pg_temp.act_as(v_tutor);
  begin
    set local role authenticated;
    perform public.upsert_review(v_tutor_profile, v_tutor, 5, 'x');
    raise exception 'self review: upsert_review should fail';
  exception when insufficient_privilege then null;
  end;

  -- Eligible upsert, then an edit of the same row ------------------------------
  perform pg_temp.act_as(v_student);
  set local role authenticated;
  v_id := public.upsert_review(v_profile, v_tutor, 5, ' מצוין ');
  v_id2 := public.upsert_review(v_profile, v_tutor, 3, 'עודכן');
  reset role;
  if v_id is null or v_id <> v_id2 then
    raise exception 'second upsert_review should update the same row';
  end if;
  select * into r from public.reviews where id = v_id;
  if r.rating <> 3 or r.body <> 'עודכן' or r.updated_at is null or r.student_id <> v_student
     or r.student_profile_id <> v_profile or r.student_first_name <> 'נועה' then
    raise exception 'upsert_review stored unexpected values';
  end if;
  if (select count(*) from public.reviews where tutor_id = v_tutor and student_profile_id = v_profile) <> 1 then
    raise exception 'expected one review per profile and tutor';
  end if;
  if public.student_profile_is_empty(v_profile) then
    raise exception 'a profile with a review should not be empty';
  end if;

  -- Legacy client insert: the trigger fills the profile and the default name.
  perform pg_temp.act_as(v_legacy);
  set local role authenticated;
  insert into public.reviews (tutor_id, student_id, rating, body) values (v_tutor, v_legacy, 4, '');
  reset role;
  if not exists (
    select 1 from public.reviews
    where tutor_id = v_tutor and student_profile_id = v_legacy_profile and student_first_name = 'תלמיד/ה'
  ) then
    raise exception 'legacy insert: trigger did not fill student_profile_id and student_first_name';
  end if;

  -- Direct update is denied; a student's delete removes nothing ---------------
  perform pg_temp.act_as(v_student);
  begin
    set local role authenticated;
    update public.reviews set rating = 1 where id = v_id;
    raise exception 'direct update should be denied';
  exception when insufficient_privilege then null;
  end;
  set local role authenticated;
  delete from public.reviews where id = v_id;
  get diagnostics v_rows = row_count;
  reset role;
  if v_rows <> 0 then
    raise exception 'a student deleted a review';
  end if;

  -- Anon: no student columns; tutor_stats lists exactly the approved tutors ----
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  begin
    set local role anon;
    perform student_profile_id from public.reviews;
    raise exception 'anon read reviews.student_profile_id';
  exception when insufficient_privilege then null;
  end;
  begin
    set local role anon;
    perform student_id from public.reviews;
    raise exception 'anon read reviews.student_id';
  exception when insufficient_privilege then null;
  end;
  set local role anon;
  select array_agg(s.tutor_id order by s.tutor_id) into v_ids from public.tutor_stats() s;
  select * into r from public.tutor_stats() s where s.tutor_id = v_tutor;
  reset role;
  select array_agg(t.id order by t.id) into v_approved from public.tutors t where t.status = 'approved';
  if v_ids is distinct from v_approved or v_pending = any (v_ids) then
    raise exception 'tutor_stats should return exactly the approved tutors';
  end if;
  if r.review_count <> 2 or r.rating_avg <> 3.5 or r.completed_lessons <> 2 or r.students <> 2 then
    raise exception 'tutor_stats returned unexpected counts for the test tutor';
  end if;

  -- Deleting the profile keeps its review, anonymized ---------------------------
  delete from public.student_profiles where id = v_profile;
  select student_profile_id, student_first_name into r from public.reviews where id = v_id;
  if r.student_profile_id is not null or r.student_first_name <> 'תלמיד/ה' then
    raise exception 'deleting a profile should anonymize its review';
  end if;

  -- An admin deletes a review --------------------------------------------------
  perform pg_temp.act_as(v_admin);
  set local role authenticated;
  delete from public.reviews where id = v_id;
  get diagnostics v_rows = row_count;
  reset role;
  if v_rows <> 1 or exists (select 1 from public.reviews where id = v_id) then
    raise exception 'admin delete should remove the review';
  end if;
end;
$$;
