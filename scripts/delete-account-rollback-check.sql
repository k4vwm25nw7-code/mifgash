begin;

-- Migration under test (must match supabase/migrations/0020_delete_account.sql).
alter table public.bookings
  alter column student_profile_id drop not null,
  alter column tutor_id drop not null;

alter table public.bookings drop constraint if exists bookings_student_profile_id_fkey;
alter table public.bookings
  add constraint bookings_student_profile_id_fkey
    foreign key (student_profile_id) references public.student_profiles (id) on delete set null;

alter table public.bookings drop constraint if exists bookings_tutor_id_fkey;
alter table public.bookings
  add constraint bookings_tutor_id_fkey
    foreign key (tutor_id) references public.tutors (id) on delete set null;

alter table public.bookings drop constraint if exists bookings_not_self;
alter table public.bookings
  add constraint bookings_not_self
    check (booked_by is null or tutor_id is null or booked_by <> tutor_id);

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_family uuid;
  v_profiles uuid[];
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if exists (select 1 from public.tutors t where t.id = v_uid) then
    perform 1 from public.tutors t where t.id = v_uid for no key update;
    update public.bookings b
    set status = 'cancelled'
    where b.tutor_id = v_uid
      and b.status in ('pending', 'confirmed')
      and b.starts_at > now();
  end if;

  select m.family_id into v_family
  from public.family_members m
  where m.user_id = v_uid;

  if v_family is not null then
    if exists (
      select 1 from public.family_members m
      where m.family_id = v_family and m.user_id <> v_uid
    ) then
      update public.bookings b
      set booked_by_name = ''
      where b.booked_by = v_uid;
    else
      select array_agg(sp.id) into v_profiles
      from public.student_profiles sp
      where sp.family_id = v_family;

      update public.bookings b
      set status = 'cancelled'
      where b.student_profile_id = any (v_profiles)
        and b.status in ('pending', 'confirmed')
        and b.starts_at > now();

      update public.bookings b
      set student_name = 'תלמיד/ה',
          booked_by_name = '',
          note = ''
      where b.student_profile_id = any (v_profiles);
    end if;
  end if;

  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

do $$
declare
  v_uid uuid := gen_random_uuid();
  v_email text := 'rollback-delete-' || v_uid::text || '@example.com';
  v_family uuid;
  v_profile uuid;
  v_can_null_student boolean;
  v_can_null_tutor boolean;
  v_anon_exec boolean;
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

  select m.family_id into v_family from public.family_members m where m.user_id = v_uid;
  select sp.id into v_profile
  from public.student_profiles sp
  where sp.family_id = v_family
  order by sp.created_at
  limit 1;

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

rollback;