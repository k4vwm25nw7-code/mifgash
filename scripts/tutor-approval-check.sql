-- Rollback-only check of tutor approval emails (see AGENTS.md). Run before applying 0037:
--   (echo "begin;"; cat supabase/migrations/0037_tutor_approval_emails.sql; cat scripts/tutor-approval-check.sql; echo "rollback;") > /tmp/check.sql
-- and post /tmp/check.sql to the Management API database/query endpoint. HTTP 201 = every assertion held.

create function pg_temp.make_tutor(
  p_id uuid,
  p_subjects text[],
  p_levels text[],
  p_online boolean,
  p_in_person boolean,
  p_price int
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
      'rollback-approve-' || p_id::text || '@example.com',
      extensions.crypt('x', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
    );
  end if;
  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, price_ils, status,
    min_notice_hours, cancel_window_hours, is_demo
  ) values (
    p_id, 'מורה בדיקה', '', p_subjects, p_levels, array['מרכז']::text[],
    p_online, p_in_person, p_price, 'pending', 0, 0, false
  );
  insert into public.tutor_private (tutor_id, payment_url) values (p_id, 'https://payboxapp.com/test');
  insert into public.lesson_types (tutor_id, name, minutes, price_ils) values (p_id, 'שיעור', 60, p_price);
  return p_id;
end;
$$;

-- Schema: composite PK, RLS, no client grants.
do $$
begin
  if not exists (
    select 1 from pg_constraint c
    where c.conrelid = 'public.tutor_approval_emails'::regclass
      and c.contype = 'p'
      and pg_get_constraintdef(c.oid) like '%tutor_id%'
      and pg_get_constraintdef(c.oid) like '%channel%'
  ) then
    raise exception 'tutor_approval_emails primary key is not (tutor_id, channel)';
  end if;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.tutor_approval_emails'::regclass) then
    raise exception 'tutor_approval_emails has RLS off';
  end if;
  if has_table_privilege('authenticated', 'public.tutor_approval_emails', 'select')
     or has_table_privilege('anon', 'public.tutor_approval_emails', 'select')
     or has_table_privilege('authenticated', 'public.tutor_approval_emails', 'insert')
     or has_table_privilege('anon', 'public.tutor_approval_emails', 'insert') then
    raise exception 'tutor_approval_emails is accessible by clients';
  end if;
  if has_function_privilege('authenticated', 'public.tutor_approval_enqueue(uuid)', 'execute')
     or has_function_privilege('anon', 'public.tutor_approval_enqueue(uuid)', 'execute') then
    raise exception 'clients may execute tutor_approval_enqueue';
  end if;
end;
$$;

-- pending -> approved enqueues one row via trigger.
do $$
declare
  v_tutor uuid := gen_random_uuid();
  v_count int;
begin
  perform pg_temp.make_tutor(v_tutor, array['מתמטיקה'], array['בגרויות'], true, false, 100);
  update public.tutors set status = 'approved' where id = v_tutor;
  select count(*) into v_count from public.tutor_approval_emails where tutor_id = v_tutor;
  if v_count <> 1 then raise exception 'pending->approved should enqueue 1 row, got %', v_count; end if;
end;
$$;

-- approved -> approved re-save enqueues nothing.
do $$
declare
  v_tutor uuid := gen_random_uuid();
  v_count int;
begin
  perform pg_temp.make_tutor(v_tutor, array['מתמטיקה'], array['בגרויות'], true, false, 100);
  update public.tutors set status = 'approved' where id = v_tutor;
  delete from public.tutor_approval_emails where tutor_id = v_tutor;
  update public.tutors set status = 'approved' where id = v_tutor;
  select count(*) into v_count from public.tutor_approval_emails where tutor_id = v_tutor;
  if v_count <> 0 then raise exception 'approved re-save enqueued % rows', v_count; end if;
end;
$$;

-- pending -> rejected enqueues nothing.
do $$
declare
  v_tutor uuid := gen_random_uuid();
begin
  perform pg_temp.make_tutor(v_tutor, array['מתמטיקה'], array['בגרויות'], true, false, 100);
  update public.tutors set status = 'rejected' where id = v_tutor;
  if exists (select 1 from public.tutor_approval_emails where tutor_id = v_tutor) then
    raise exception 'pending->rejected should not enqueue';
  end if;
end;
$$;

-- rejected -> approved enqueues one row when absent.
do $$
declare
  v_tutor uuid := gen_random_uuid();
  v_count int;
begin
  perform pg_temp.make_tutor(v_tutor, array['מתמטיקה'], array['בגרויות'], true, false, 100);
  update public.tutors set status = 'rejected' where id = v_tutor;
  update public.tutors set status = 'approved' where id = v_tutor;
  select count(*) into v_count from public.tutor_approval_emails where tutor_id = v_tutor;
  if v_count <> 1 then raise exception 'rejected->approved should enqueue 1 row, got %', v_count; end if;
end;
$$;

-- approved -> rejected -> approved leaves exactly one row (no second mail row).
do $$
declare
  v_tutor uuid := gen_random_uuid();
  v_count int;
begin
  perform pg_temp.make_tutor(v_tutor, array['מתמטיקה'], array['בגרויות'], true, false, 100);
  update public.tutors set status = 'approved' where id = v_tutor;
  update public.tutors set status = 'rejected' where id = v_tutor;
  update public.tutors set status = 'approved' where id = v_tutor;
  select count(*) into v_count from public.tutor_approval_emails where tutor_id = v_tutor;
  if v_count <> 1 then raise exception 're-approve with existing PK should stay at 1 row, got %', v_count; end if;
end;
$$;

-- is_demo tutor enqueues nothing.
do $$
declare
  v_tutor uuid := gen_random_uuid();
begin
  perform pg_temp.make_tutor(v_tutor, array['מתמטיקה'], array['בגרויות'], true, false, 100);
  update public.tutors set is_demo = true where id = v_tutor;
  update public.tutors set status = 'approved' where id = v_tutor;
  if exists (select 1 from public.tutor_approval_emails where tutor_id = v_tutor) then
    raise exception 'is_demo approval should not enqueue';
  end if;
end;
$$;