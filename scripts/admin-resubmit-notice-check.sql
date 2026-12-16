-- Rollback-only check of 0064 (admin notice when a rejected tutor resubmits). Run:
--   (echo "begin;"; cat supabase/migrations/0064_admin_notice_on_resubmit.sql; cat scripts/admin-resubmit-notice-check.sql; echo "rollback;") > /tmp/resubmit-check.sql
-- and post /tmp/resubmit-check.sql to the Management API database/query endpoint. HTTP 201 = every assertion held.

do $$
declare
  v_id uuid := gen_random_uuid();
  v_row record;
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
    'rollback-resubmit-' || v_id::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, status,
    min_notice_hours, cancel_window_hours, email
  ) values (
    v_id, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 'pending', 0, 0, 'rollback-resubmit@example.com'
  );
  -- The insert queued the first notice; mark it sent and failed-before, as after a real run.
  update public.admin_tutor_notice_emails set sent_at = now(), attempts = 2 where tutor_id = v_id;

  update public.tutors set status = 'rejected' where id = v_id;
  select * into v_row from public.admin_tutor_notice_emails where tutor_id = v_id;
  if v_row.sent_at is null then
    raise exception 'rejecting must not re-arm the admin notice';
  end if;

  -- The 0050 trigger turns a profile edit of a rejected tutor into pending.
  update public.tutors set bio = 'תיאור מתוקן' where id = v_id;
  if (select status from public.tutors where id = v_id) <> 'pending' then
    raise exception 'edit of a rejected tutor should move it to pending';
  end if;
  select * into v_row from public.admin_tutor_notice_emails where tutor_id = v_id;
  if v_row.sent_at is not null or v_row.claimed_at is not null or v_row.attempts <> 0 then
    raise exception 'resubmit should re-arm the admin notice, got sent_at % attempts %', v_row.sent_at, v_row.attempts;
  end if;

  -- pending -> approved -> pending (unlist) is not a resubmit.
  update public.admin_tutor_notice_emails set sent_at = now() where tutor_id = v_id;
  insert into public.lesson_types (tutor_id, name, minutes, price_ils) values (v_id, 'שיעור', 60, 150);
  update public.tutors set status = 'approved' where id = v_id;
  update public.tutors set status = 'pending' where id = v_id;
  if (select sent_at from public.admin_tutor_notice_emails where tutor_id = v_id) is null then
    raise exception 'unlisting must not re-arm the admin notice';
  end if;
end;
$$;
