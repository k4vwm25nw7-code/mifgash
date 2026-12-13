-- Rollback-only check of new-tutor email alerts (see AGENTS.md). Run before applying 0030:
--   (echo "begin;"; cat supabase/migrations/0030_tutor_alerts.sql; cat scripts/tutor-alerts-check.sql; echo "rollback;") > /tmp/check.sql
-- and post /tmp/check.sql to the Management API database/query endpoint. HTTP 201 = every assertion held.

create function pg_temp.alert_user(p_tag text)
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
    'rollback-alert-' || p_tag || '-' || v_uid::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
  return v_uid;
end;
$$;

create function pg_temp.test_pattern_user(p_tag text)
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
  'test-student-' || v_uid::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
  return v_uid;
end;
$$;

create function pg_temp.as_user(p_uid uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid::text, 'role', 'authenticated')::text, true);
$$;

create function pg_temp.make_tutor(
  p_id uuid,
  p_subjects text[],
  p_levels text[],
  p_online boolean,
  p_in_person boolean,
  p_price int,
  p_demo boolean default false,
  p_base int default null,
  p_radius numeric default null,
  p_extra int[] default '{}'
)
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
      'rollback-tutor-' || p_id::text || '@example.com',
      extensions.crypt('x', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
    );
  end if;
  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status,
    min_notice_hours, cancel_window_hours, is_demo,
    base_locality_id, radius_km, extra_locality_ids
  ) values (
    p_id, 'מורה בדיקה', '', p_subjects, p_levels, array['מרכז']::text[],
    p_online, p_in_person, p_price, 'pending', 0, 0, p_demo,
    p_base, p_radius, p_extra
  );
  insert into public.tutor_private (tutor_id, payment_url) values (p_id, 'https://payboxapp.com/test');
  insert into public.lesson_types (tutor_id, name, minutes, price_ils) values (p_id, 'שיעור', 60, p_price);
  return p_id;
end;
$$;

-- Schema and grants
do $$
begin
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.tutor_alerts'::regclass) then
    raise exception 'tutor_alerts has RLS off';
  end if;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.tutor_alert_emails'::regclass) then
    raise exception 'tutor_alert_emails has RLS off';
  end if;
  if has_table_privilege('authenticated', 'public.tutor_alert_emails', 'select')
     or has_table_privilege('anon', 'public.tutor_alert_emails', 'select') then
    raise exception 'tutor_alert_emails is readable by clients';
  end if;
  if has_column_privilege('authenticated', 'public.tutor_alerts', 'unsubscribe_token', 'select')
     or has_column_privilege('anon', 'public.tutor_alerts', 'unsubscribe_token', 'select') then
    raise exception 'unsubscribe_token is readable by clients';
  end if;
  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    where c.relname = 'tutors' and t.tgname = 'tutors_enqueue_alert_emails' and not t.tgisinternal
  ) then
    raise exception 'tutors_enqueue_alert_emails trigger is missing';
  end if;
end;
$$;

-- Owner-only RLS and anon hidden; sixth alert fails.
do $$
declare
  v_a uuid := pg_temp.alert_user('a');
  v_b uuid := pg_temp.alert_user('b');
  v_id uuid;
  i int;
begin
  perform pg_temp.as_user(v_a);
  set local role authenticated;
  insert into public.tutor_alerts (subjects) values (array['מתמטיקה']::text[]) returning id into v_id;
  if (select count(*) from public.tutor_alerts where user_id = v_a) <> 1 then
    raise exception 'owner insert failed';
  end if;
  perform pg_temp.as_user(v_b);
  if exists (select 1 from public.tutor_alerts where id = v_id) then
    raise exception 'other user can read alert';
  end if;
  reset role;

  perform pg_temp.as_user(v_a);
  set local role authenticated;
  for i in 2..5 loop
    insert into public.tutor_alerts (levels) values (array['בגרויות']::text[]);
  end loop;
  begin
    insert into public.tutor_alerts (mode) values ('online');
    raise exception 'sixth alert should have failed';
  exception when sqlstate '22023' then
    null;
  end;
  reset role;

  set local role anon;
  begin
    perform 1 from public.tutor_alerts;
    raise exception 'anon can read tutor_alerts';
  exception when insufficient_privilege then
    null;
  end;
  reset role;
end;
$$;

-- tutor_alert_matches: subjects OR, levels OR, domain, price, mode/locality.
do $$
declare
  v_tutor uuid := gen_random_uuid();
  v_student uuid := pg_temp.alert_user('m1');
  v_alert uuid;
  v_loc int;
begin
  select id into v_loc from public.localities where population > 0 order by id limit 1;
  perform pg_temp.make_tutor(v_tutor, array['מתמטיקה','גיטרה'], array['בגרויות','מתחילים'], true, true, 180, false, v_loc, 5);

  perform pg_temp.as_user(v_student);
  set local role authenticated;
  insert into public.tutor_alerts (subjects) values (array['פיזיקה']::text[])
  returning id into v_alert;
  reset role;
  if public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'subject mismatch should not match';
  end if;
  update public.tutor_alerts set subjects = array['מתמטיקה','כימיה'] where id = v_alert;
  if not public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'subject OR should match';
  end if;

  update public.tutor_alerts set subjects = null, levels = array['פסיכומטרי'] where id = v_alert;
  if public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'level mismatch should not match';
  end if;
  update public.tutor_alerts set levels = array['מתחילים'] where id = v_alert;
  if not public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'level OR should match';
  end if;

  update public.tutor_alerts set levels = null, domain = 'music' where id = v_alert;
  if not public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'music domain should match גיטרה';
  end if;
  update public.tutor_alerts set domain = 'academic' where id = v_alert;
  if not public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'academic domain should match מתמטיקה';
  end if;

  update public.tutor_alerts set domain = null, max_price = 150 where id = v_alert;
  if public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'price cap 150 should reject price 180';
  end if;
  update public.tutor_alerts set max_price = 200 where id = v_alert;
  if not public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'price cap 200 should match';
  end if;

  update public.tutor_alerts set max_price = null, mode = 'online' where id = v_alert;
  update public.tutors set online = false where id = v_tutor;
  if public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'online-only should not match offline tutor';
  end if;
  update public.tutors set online = true, in_person = true where id = v_tutor;

  update public.tutor_alerts set mode = 'in_person', locality = v_loc where id = v_alert;
  if not public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'in_person locality in coverage should match';
  end if;

  update public.tutor_alerts set mode = null, locality = v_loc where id = v_alert;
  update public.tutors set online = false, in_person = true where id = v_tutor;
  if not public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'locality with no mode should match in_person coverage';
  end if;

  -- Radius via coverage_locality_ids (Tel Aviv 5000, 15 km covers Ramat Gan 8600, not Haifa 4000).
  update public.tutors set
    base_locality_id = 5000,
    radius_km = 15,
    extra_locality_ids = '{}',
    excluded_locality_ids = '{}',
    online = false,
    in_person = true
  where id = v_tutor;
  if not (select 8600 = any (coverage_locality_ids) from public.tutors where id = v_tutor) then
    raise exception 'fixture: Ramat Gan should be in coverage from Tel Aviv 15km';
  end if;
  if (select 4000 = any (coverage_locality_ids) from public.tutors where id = v_tutor) then
    raise exception 'fixture: Haifa should not be in Tel Aviv 15km coverage';
  end if;
  update public.tutor_alerts set mode = 'in_person', locality = 8600 where id = v_alert;
  if not public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'radius: Ramat Gan in_person should match';
  end if;
  update public.tutor_alerts set mode = null, locality = 8600 where id = v_alert;
  if not public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'radius: Ramat Gan with mode null should match';
  end if;
  update public.tutor_alerts set locality = 4000 where id = v_alert;
  if public.tutor_alert_matches(v_alert, v_tutor) then
    raise exception 'radius: Haifa outside coverage should not match';
  end if;

  delete from public.tutor_alerts where id = v_alert;
end;
$$;

-- Enqueue: skips demo, test-pattern owner, self; dedupes; inactive ignored.
do $$
declare
  v_student uuid := pg_temp.alert_user('e1');
  v_self uuid := gen_random_uuid();
  v_demo uuid := gen_random_uuid();
  v_test uuid := pg_temp.test_pattern_user('e');
  v_alert uuid;
  v_inactive uuid;
  v_loc int;
  n int;
  v_count int;
begin
  select id into v_loc from public.localities order by id offset 1 limit 1;
  perform pg_temp.make_tutor(v_self, array['אנגלית'], array['פסיכומטרי'], true, false, 120);
  perform pg_temp.make_tutor(v_demo, array['אנגלית'], array['פסיכומטרי'], true, false, 120, true);
  perform pg_temp.make_tutor(v_test, array['אנגלית'], array['פסיכומטרי'], true, false, 120);

  n := public.tutor_alerts_enqueue_for_tutor(v_demo);
  if n <> 0 then raise exception 'demo tutor should not enqueue'; end if;

  n := public.tutor_alerts_enqueue_for_tutor(v_test);
  if n <> 0 then raise exception 'test-pattern tutor should not enqueue'; end if;

  perform pg_temp.as_user(v_self);
  set local role authenticated;
  insert into public.tutor_alerts (subjects) values (array['אנגלית']::text[]);
  reset role;
  n := public.tutor_alerts_enqueue_for_tutor(v_self);
  if n <> 0 then raise exception 'self-tutor should not enqueue'; end if;

  perform pg_temp.as_user(v_student);
  set local role authenticated;
  insert into public.tutor_alerts (subjects) values (array['אנגלית']::text[]) returning id into v_alert;
  insert into public.tutor_alerts (subjects) values (array['אנגלית']::text[]) returning id into v_inactive;
  perform pg_temp.as_user(v_test);
  insert into public.tutor_alerts (subjects) values (array['אנגלית']::text[]);
  reset role;
  update public.tutor_alerts set active = false where id = v_inactive;

  reset role;
  update public.tutors set status = 'approved' where id = v_self;
  select count(*) into v_count from public.tutor_alert_emails where tutor_id = v_self and alert_id = v_alert;
  if v_count <> 1 then raise exception 'approval should queue one outbox row, got %', v_count; end if;

  n := public.tutor_alerts_enqueue_for_tutor(v_self);
  if n <> 0 then raise exception 'enqueue should dedupe'; end if;

  if exists (select 1 from public.tutor_alert_emails e where e.alert_id = v_inactive) then
    raise exception 'inactive alert queued';
  end if;
end;
$$;

-- Approval trigger queues exactly one row per matching alert; re-approval does not duplicate.
do $$
declare
  v_student uuid := pg_temp.alert_user('tr');
  v_tutor uuid := gen_random_uuid();
  v_alert uuid;
  v_count int;
begin
  perform pg_temp.make_tutor(v_tutor, array['אנגלית'], array['בגרויות'], true, false, 100);
  perform pg_temp.as_user(v_student);
  set local role authenticated;
  insert into public.tutor_alerts (subjects) values (array['אנגלית']::text[]) returning id into v_alert;
  reset role;

  update public.tutors set status = 'approved' where id = v_tutor;
  select count(*) into v_count from public.tutor_alert_emails where tutor_id = v_tutor and alert_id = v_alert;
  if v_count <> 1 then
    raise exception 'approval trigger should queue one row, got %', v_count;
  end if;

  update public.tutors set status = 'pending' where id = v_tutor;
  update public.tutors set status = 'approved' where id = v_tutor;
  select count(*) into v_count from public.tutor_alert_emails where tutor_id = v_tutor and alert_id = v_alert;
  if v_count <> 1 then
    raise exception 're-approval duplicated outbox (% rows)', v_count;
  end if;
end;
$$;