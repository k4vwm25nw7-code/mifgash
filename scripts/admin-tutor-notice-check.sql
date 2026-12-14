-- Rollback-only check of admin new-tutor notices (see AGENTS.md). Run before applying 0038:
--   (echo "begin;"; cat supabase/migrations/0038_admin_new_tutor_notice.sql; cat scripts/admin-tutor-notice-check.sql; echo "rollback;") > /tmp/admin-check.sql
-- and post /tmp/admin-check.sql to the Management API database/query endpoint. HTTP 201 = every assertion held.

create function pg_temp.admin_notice_user(p_tag text)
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
    'rollback-admin-' || p_tag || '-' || v_uid::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
  return v_uid;
end;
$$;

create function pg_temp.admin_notice_tutor(p_id uuid, p_demo boolean default false)
returns uuid
language plpgsql
as $$
begin
  if not exists (select 1 from auth.users where id = p_id) then
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated',
      'rollback-admin-tutor-' || p_id::text || '@example.com',
      extensions.crypt('x', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
    );
  end if;
  if p_demo then
    execute 'set local role service_role';
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  end if;
  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status,
    min_notice_hours, cancel_window_hours, is_demo
  ) values (
    p_id, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 150, 'pending', 0, 0, p_demo
  );
  insert into public.tutor_private (tutor_id, payment_url) values (p_id, 'https://payboxapp.com/test');
  insert into public.lesson_types (tutor_id, name, minutes, price_ils) values (p_id, 'שיעור', 60, 150);
  return p_id;
end;
$$;

create function pg_temp.test_pattern_tutor()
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
    'test-tutor-' || v_uid::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status,
    min_notice_hours, cancel_window_hours
  ) values (
    v_uid, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 150, 'pending', 0, 0
  );
  insert into public.tutor_private (tutor_id, payment_url) values (v_uid, 'https://payboxapp.com/test');
  insert into public.lesson_types (tutor_id, name, minutes, price_ils) values (v_uid, 'שיעור', 60, 150);
  return v_uid;
end;
$$;

-- Schema: RLS, no client grants, trigger present.
do $$
begin
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.admin_tutor_notice_emails'::regclass) then
    raise exception 'admin_tutor_notice_emails has RLS off';
  end if;
  if has_table_privilege('authenticated', 'public.admin_tutor_notice_emails', 'select')
     or has_table_privilege('anon', 'public.admin_tutor_notice_emails', 'select') then
    raise exception 'admin_tutor_notice_emails is readable by clients';
  end if;
  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    where c.relname = 'tutors' and t.tgname = 'tutors_enqueue_admin_notice' and not t.tgisinternal
  ) then
    raise exception 'tutors_enqueue_admin_notice trigger is missing';
  end if;
end;
$$;

-- Real tutor insert queues exactly one row; test-pattern and demo do not.
do $$
declare
  v_real uuid := gen_random_uuid();
  v_demo uuid := gen_random_uuid();
  v_test uuid;
  v_count int;
begin
  perform pg_temp.admin_notice_tutor(v_real);
  select count(*) into v_count from public.admin_tutor_notice_emails where tutor_id = v_real;
  if v_count <> 1 then
    raise exception 'real tutor should queue one admin notice, got %', v_count;
  end if;

  v_test := pg_temp.test_pattern_tutor();
  select count(*) into v_count from public.admin_tutor_notice_emails where tutor_id = v_test;
  if v_count <> 0 then
    raise exception 'test-pattern tutor should not queue admin notice, got %', v_count;
  end if;

  perform pg_temp.admin_notice_tutor(v_demo, true);
  select count(*) into v_count from public.admin_tutor_notice_emails where tutor_id = v_demo;
  if v_count <> 0 then
    raise exception 'demo tutor should not queue admin notice, got %', v_count;
  end if;

  delete from public.tutors where id = v_real;
  if exists (select 1 from public.admin_tutor_notice_emails where tutor_id = v_real) then
    raise exception 'deleting tutor should remove admin notice row';
  end if;
end;
$$;