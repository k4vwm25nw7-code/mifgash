-- In-app account deletion: nullable booking parties after the other side is
-- deleted, and delete_my_account() for the signed-in user.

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

-- A booking nobody can reach any more (both parties deleted) is removed.
create function public.bookings_drop_orphan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.bookings where id = new.id;
  return null;
end;
$$;

revoke all on function public.bookings_drop_orphan() from public, anon, authenticated;

create trigger bookings_drop_orphan
  after update of tutor_id, student_profile_id on public.bookings
  for each row
  when (new.tutor_id is null and new.student_profile_id is null)
  execute function public.bookings_drop_orphan();

create function public.delete_my_account()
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

  -- Tutor: cancel upcoming lessons on this calendar, then auth delete drops
  -- tutor data and nulls bookings.tutor_id.
  if exists (select 1 from public.tutors t where t.id = v_uid) then
    perform 1 from public.tutors t where t.id = v_uid for no key update;
    update public.bookings b
    set status = 'cancelled'
    where b.tutor_id = v_uid
      and b.status in ('pending', 'confirmed')
      and b.starts_at > now();
  end if;

  -- Family login: shared family vs last member.
  select m.family_id into v_family
  from public.family_members m
  where m.user_id = v_uid;

  if v_family is not null then
    perform 1 from public.families f where f.id = v_family for update;

    if exists (
      select 1 from public.family_members m
      where m.family_id = v_family and m.user_id <> v_uid
    ) then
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