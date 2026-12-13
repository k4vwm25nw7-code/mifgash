-- Rollback-only check of leave_family / remove_family_member / delete_my_account (see AGENTS.md). Run before applying 0024:
--   (echo "begin;"; cat supabase/migrations/0024_family_leave.sql; cat scripts/family-leave-check.sql; echo "rollback;") > /tmp/check.sql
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
    'rollback-leave-' || p_tag || '-' || v_uid::text || '@example.com',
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
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status
  ) values (
    v_tutor, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 120, 'pending'
  );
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

-- Privileges and schema.
do $$
begin
  if has_function_privilege('anon', 'public.leave_family()', 'execute')
     or has_function_privilege('anon', 'public.remove_family_member(uuid)', 'execute') then
    raise exception 'anon may execute leave_family or remove_family_member';
  end if;
  if not has_function_privilege('authenticated', 'public.leave_family()', 'execute')
     or not has_function_privilege('authenticated', 'public.remove_family_member(uuid)', 'execute') then
    raise exception 'authenticated cannot execute leave_family or remove_family_member';
  end if;
  if has_function_privilege('authenticated', 'public.detach_member(uuid, uuid, uuid)', 'execute') then
    raise exception 'authenticated may execute detach_member';
  end if;
  if has_table_privilege('authenticated', 'public.tutor_cancel_emails', 'select')
     or has_table_privilege('anon', 'public.tutor_cancel_emails', 'select') then
    raise exception 'tutor_cancel_emails is readable by clients';
  end if;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.tutor_cancel_emails'::regclass) then
    raise exception 'tutor_cancel_emails has RLS off';
  end if;
  if not has_column_privilege('authenticated', 'public.bookings', 'cancel_reason', 'select') then
    raise exception 'cancel_reason is not selectable';
  end if;
  if not exists (select 1 from cron.job j where j.jobname = 'send-tutor-notices') then
    raise exception 'cron job send-tutor-notices is missing';
  end if;
end;
$$;

-- The only login cannot leave.
do $$
declare
  v_uid uuid := pg_temp.check_user('solo');
begin
  perform pg_temp.as_user(v_uid);
  set local role authenticated;
  begin
    perform public.leave_family();
    raise exception 'solo leave succeeded';
  exception when sqlstate '22023' then
    null;
  end;
  reset role;
end;
$$;

-- A parent leaves: new family with a fresh profile; the child is promoted and
-- keeps the profile; the leaver's booker snapshot and unused invite are gone.
do $$
declare
  v_parent uuid := pg_temp.check_user('p');
  v_child uuid := pg_temp.check_user('c');
  v_family uuid;
  v_profile uuid;
  v_lt uuid := pg_temp.check_tutor();
  v_booking uuid;
  v_member public.family_members;
begin
  select m.family_id into v_family from public.family_members m where m.user_id = v_parent;
  select sp.id into v_profile from public.student_profiles sp where sp.family_id = v_family;
  delete from public.family_members where user_id = v_child;
  insert into public.family_members (user_id, family_id, role, student_profile_id)
  values (v_child, v_family, 'child', v_profile);
  v_booking := pg_temp.check_booking(v_lt, v_profile, v_parent, 10);
  insert into public.family_invites (family_id, token_hash, kind, created_by)
  values (v_family, extensions.digest('leave-check-token', 'sha256'), 'parent', v_parent);

  perform pg_temp.as_user(v_parent);
  set local role authenticated;
  perform public.leave_family();
  if exists (select 1 from public.student_profiles sp where sp.id = v_profile) then
    raise exception 'the leaver still sees the old profile';
  end if;
  reset role;

  select * into v_member from public.family_members m where m.user_id = v_parent;
  if v_member.family_id = v_family or v_member.role <> 'parent'
     or (select count(*) from public.student_profiles sp where sp.family_id = v_member.family_id and sp.name = 'תלמיד/ה') <> 1 then
    raise exception 'leaver is not the parent of a new family with a fresh profile';
  end if;
  select * into v_member from public.family_members m where m.user_id = v_child;
  if v_member.family_id <> v_family or v_member.role <> 'parent' or v_member.student_profile_id is not null then
    raise exception 'the remaining child was not promoted';
  end if;
  if not exists (select 1 from public.student_profiles sp where sp.id = v_profile and sp.family_id = v_family) then
    raise exception 'the old family lost its profile';
  end if;
  if not exists (select 1 from public.bookings b where b.id = v_booking and b.booked_by is null and b.booked_by_name = '') then
    raise exception 'the leaver is still the booker';
  end if;
  if exists (select 1 from public.family_invites i where i.family_id = v_family and i.created_by = v_parent) then
    raise exception 'the leaver''s unused invite survived';
  end if;
end;
$$;

-- A parent removes a child: the child takes its profile and booking; a
-- stranger cannot be removed.
do $$
declare
  v_parent uuid := pg_temp.check_user('rp');
  v_child uuid := pg_temp.check_user('rc');
  v_stranger uuid := pg_temp.check_user('rs');
  v_family uuid;
  v_profile uuid;
  v_lt uuid := pg_temp.check_tutor();
  v_booking uuid;
  v_member public.family_members;
begin
  select m.family_id into v_family from public.family_members m where m.user_id = v_parent;
  insert into public.student_profiles (family_id, name) values (v_family, 'יואב') returning id into v_profile;
  delete from public.family_members where user_id = v_child;
  insert into public.family_members (user_id, family_id, role, student_profile_id)
  values (v_child, v_family, 'child', v_profile);
  v_booking := pg_temp.check_booking(v_lt, v_profile, v_parent, 11);

  perform pg_temp.as_user(v_parent);
  set local role authenticated;
  begin
    perform public.remove_family_member(v_stranger);
    raise exception 'removed a login of another family';
  exception when sqlstate 'P0002' then
    null;
  end;
  perform public.remove_family_member(v_child);
  reset role;

  select * into v_member from public.family_members m where m.user_id = v_child;
  if v_member.family_id = v_family or v_member.role <> 'parent' then
    raise exception 'removed child is not the parent of a new family';
  end if;
  if not exists (
    select 1 from public.student_profiles sp where sp.id = v_profile and sp.family_id = v_member.family_id
  ) then
    raise exception 'removed child did not take its profile';
  end if;
  if not exists (
    select 1 from public.bookings b
    where b.id = v_booking and b.student_profile_id = v_profile and b.booked_by is null and b.booked_by_name = ''
  ) then
    raise exception 'moved booking kept the old family''s booker';
  end if;
  if not exists (select 1 from public.student_profiles sp where sp.family_id = v_family) then
    raise exception 'the old family has no profile';
  end if;
end;
$$;

-- delete_my_account by the last login: cancel_reason and one outbox row.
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
  v_booking := pg_temp.check_booking(v_lt, v_profile, v_student, 12);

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
  if (select count(*) from public.tutor_cancel_emails e where e.booking_id = v_booking) <> 1 then
    raise exception 'delete_my_account did not queue one tutor email';
  end if;
end;
$$;
