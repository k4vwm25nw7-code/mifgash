-- Saved tutors ("מועדפים") per student profile. Access follows can_access_student;
-- there is no update. A tutor can be saved only while approved. Rows of a tutor
-- that is later unlisted stay but the app filters them out on read (inner join on
-- approved tutors).
--
-- Per-student tables normally use ON DELETE RESTRICT on student_profile_id, but a
-- restrict FK would break empty-family cleanup (family_members_drop_empty_family,
-- auth user deletion, test-user teardown). Favorites CASCADE instead;
-- student_profile_is_empty already treats a profile with favorites as non-empty.

create table public.favorites (
  student_profile_id uuid not null references public.student_profiles (id) on delete cascade,
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (student_profile_id, tutor_id)
);

create index favorites_tutor_idx on public.favorites (tutor_id);

alter table public.favorites enable row level security;

revoke all on public.favorites from anon, authenticated;
grant select (student_profile_id, tutor_id, created_at) on public.favorites to authenticated;
grant insert (student_profile_id, tutor_id) on public.favorites to authenticated;
grant delete on public.favorites to authenticated;

create policy favorites_select_accessible on public.favorites
  for select to authenticated
  using (public.can_access_student(student_profile_id));

create policy favorites_insert_accessible on public.favorites
  for insert to authenticated
  with check (
    public.can_access_student(student_profile_id)
    and exists (select 1 from public.tutors t where t.id = tutor_id and t.status = 'approved')
  );

create policy favorites_delete_accessible on public.favorites
  for delete to authenticated
  using (public.can_access_student(student_profile_id));

-- Per-student merge / empty checks (bodies from 0017_families, extended for favorites).

create or replace function public.student_profile_is_empty(p uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.bookings b where b.student_profile_id = p)
    and not exists (select 1 from public.favorites f where f.student_profile_id = p);
$$;

create or replace function public.merge_student_profile(p_from uuid, p_into uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.bookings set student_profile_id = p_into where student_profile_id = p_from;
  insert into public.favorites (student_profile_id, tutor_id, created_at)
  select p_into, tutor_id, created_at
  from public.favorites
  where student_profile_id = p_from
  on conflict do nothing;
  delete from public.favorites where student_profile_id = p_from;
end;
$$;

revoke all on function public.student_profile_is_empty(uuid) from public, anon, authenticated;
revoke all on function public.merge_student_profile(uuid, uuid) from public, anon, authenticated;