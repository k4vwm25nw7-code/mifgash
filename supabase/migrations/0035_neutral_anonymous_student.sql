-- Neutral stored placeholder for unnamed or anonymized students: 'ללא שם'
-- replaces 'תלמיד/ה'. Existing rows are updated; display code still maps
-- the old value for safety.

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_family uuid;
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  if not exists (select 1 from public.family_members m where m.user_id = new.id) then
    insert into public.families default values returning id into v_family;
    insert into public.family_members (user_id, family_id, role) values (new.id, v_family, 'parent');
    insert into public.student_profiles (family_id, name) values (v_family, 'ללא שם');
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_my_account()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    perform 1 from public.families f where f.id = v_family for update;

    if exists (
      select 1 from public.family_members m
      where m.family_id = v_family and m.user_id <> v_uid
    ) then
      if not exists (
        select 1 from public.family_members m
        where m.family_id = v_family and m.user_id <> v_uid and m.role = 'parent'
      ) then
        update public.family_members
        set role = 'parent', student_profile_id = null
        where family_id = v_family and user_id <> v_uid;
      end if;

      update public.bookings b
      set booked_by_name = ''
      where b.booked_by = v_uid;
    else
      perform 1
      from public.student_profiles sp
      where sp.family_id = v_family
      for update;

      select array_agg(sp.id) into v_profiles
      from public.student_profiles sp
      where sp.family_id = v_family;

      with cancelled as (
        update public.bookings b
        set status = 'cancelled', cancel_reason = 'student_account_deleted'
        where b.student_profile_id = any (v_profiles)
          and b.status in ('pending', 'confirmed')
          and b.starts_at > now()
        returning b.id, b.tutor_id
      )
      insert into public.tutor_cancel_emails (booking_id, channel)
      select c.id, 'email' from cancelled c where c.tutor_id is not null
      on conflict do nothing;

      update public.bookings b
      set student_name = 'ללא שם',
          booked_by_name = '',
          note = ''
      where b.student_profile_id = any (v_profiles);
    end if;
  end if;

  delete from auth.users where id = v_uid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.detach_member(p_user uuid, p_family uuid, p_actor uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_member public.family_members;
  v_moved uuid;
  v_new uuid;
begin
  perform 1 from public.families f where f.id = p_family for update;

  select * into v_member from public.family_members m where m.user_id = p_user;
  if v_member.family_id is distinct from p_family
     or not exists (select 1 from public.family_members m where m.user_id = p_actor and m.family_id = p_family) then
    raise exception 'family changed, try again' using errcode = '40001';
  end if;
  if not exists (select 1 from public.family_members m where m.family_id = p_family and m.user_id <> p_user) then
    raise exception 'only member' using errcode = '22023';
  end if;

  -- A child takes its profile unless another login is linked to it.
  if v_member.role = 'child' and not exists (
    select 1 from public.family_members m
    where m.student_profile_id = v_member.student_profile_id and m.user_id <> p_user
  ) then
    v_moved := v_member.student_profile_id;
  end if;

  delete from public.family_invites i
  where i.family_id = p_family
    and ((i.created_by = p_user and i.used_at is null) or i.student_profile_id = v_moved);

  perform 1 from public.student_profiles sp where sp.family_id = p_family order by sp.id for update;

  insert into public.families default values returning id into v_new;
  if v_moved is not null then
    update public.student_profiles set family_id = v_new where id = v_moved;
  else
    insert into public.student_profiles (family_id, name) values (v_new, 'ללא שם');
  end if;
  update public.family_members
  set family_id = v_new, role = 'parent', student_profile_id = null
  where user_id = p_user;

  if not exists (select 1 from public.family_members m where m.family_id = p_family and m.role = 'parent') then
    update public.family_members
    set role = 'parent', student_profile_id = null
    where family_id = p_family;
  end if;
  if not exists (select 1 from public.student_profiles sp where sp.family_id = p_family) then
    insert into public.student_profiles (family_id, name) values (p_family, 'ללא שם');
  end if;

  -- A booker who no longer shares a family with the booking's profile.
  update public.bookings b
  set booked_by = null, booked_by_name = ''
  where b.booked_by is not null
    and (b.booked_by = p_user or b.student_profile_id = v_moved)
    and not exists (
      select 1
      from public.family_members m
      join public.student_profiles sp on sp.family_id = m.family_id
      where m.user_id = b.booked_by and sp.id = b.student_profile_id
    );
end;
$function$;

CREATE OR REPLACE FUNCTION public.review_first_name(p_name text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when btrim(coalesce(p_name, '')) in ('', 'תלמיד/ה', 'ללא שם') then 'ללא שם'
    else coalesce(left((regexp_match(btrim(p_name), '\S+'))[1], 60), 'ללא שם')
  end;
$function$;

CREATE OR REPLACE FUNCTION public.reviews_anonymize_on_profile_drop()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.student_profile_id is null and old.student_profile_id is not null then
    new.student_first_name := 'ללא שם';
  end if;
  return new;
end;
$function$;

alter table public.reviews alter column student_first_name set default 'ללא שם';

update public.student_profiles set name = 'ללא שם' where btrim(name) = 'תלמיד/ה';
update public.bookings set student_name = 'ללא שם' where btrim(student_name) = 'תלמיד/ה';
update public.reviews set student_first_name = 'ללא שם' where btrim(student_first_name) = 'תלמיד/ה';
update public.family_members set name = 'ללא שם' where btrim(name) = 'תלמיד/ה';
