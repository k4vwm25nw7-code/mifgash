-- Rollback-only check of 0068 (a gender-only edit resubmits a rejected tutor) and
-- that the 0064 admin notice still fires for it. Run:
--   (echo "begin;"; cat scripts/gender-resubmit-check.sql; echo "rollback;") > /tmp/gender-check.sql
-- and post /tmp/gender-check.sql to the Management API database/query endpoint. HTTP 201 = every assertion held.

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
    'rollback-gender-' || v_id::text || '@example.com',
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
  insert into public.tutors (
    id, display_name, bio, subjects, levels, regions, online, in_person, status,
    min_notice_hours, cancel_window_hours, email
  ) values (
    v_id, 'מורה בדיקה', '', array['מתמטיקה']::text[], array['בגרויות']::text[], array['מרכז']::text[],
    true, false, 'pending', 0, 0, 'rollback-gender@example.com'
  );
  update public.admin_tutor_notice_emails set sent_at = now(), attempts = 2 where tutor_id = v_id;
  update public.tutors set status = 'rejected' where id = v_id;
  insert into public.tutor_rejection_reasons (tutor_id, reason) values (v_id, 'נדרש עדכון');

  update public.tutors set gender = 'women' where id = v_id;
  if (select status from public.tutors where id = v_id) <> 'pending' then
    raise exception 'gender-only edit of a rejected tutor should move it to pending';
  end if;
  if exists (select 1 from public.tutor_rejection_reasons where tutor_id = v_id) then
    raise exception 'resubmit should clear the rejection reason';
  end if;
  select * into v_row from public.admin_tutor_notice_emails where tutor_id = v_id;
  if v_row.sent_at is not null or v_row.claimed_at is not null or v_row.attempts <> 0 then
    raise exception 'gender resubmit should re-arm the admin notice, got sent_at % attempts %', v_row.sent_at, v_row.attempts;
  end if;
end;
$$;
