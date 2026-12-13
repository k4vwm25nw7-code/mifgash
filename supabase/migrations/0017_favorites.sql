-- Saved tutors ("מועדפים"). Each user reads, adds and removes only their own
-- rows; there is no update. A tutor can be saved only while approved, and never
-- by itself. Rows of a tutor that is later unlisted stay but the app filters
-- them out on read (inner join on approved tutors).

create table public.favorites (
  student_id uuid not null references auth.users (id) on delete cascade,
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (student_id, tutor_id),
  check (student_id <> tutor_id)
);

-- The primary key covers lookups by student; this one serves the tutor FK cascade.
create index favorites_tutor_idx on public.favorites (tutor_id);

alter table public.favorites enable row level security;

revoke all on public.favorites from anon, authenticated;
grant select (student_id, tutor_id, created_at) on public.favorites to authenticated;
grant insert (student_id, tutor_id) on public.favorites to authenticated;
grant delete on public.favorites to authenticated;

create policy favorites_select_own on public.favorites
  for select to authenticated
  using (student_id = (select auth.uid()));

-- The tutor subquery runs under the caller's tutors RLS and hits its primary key.
create policy favorites_insert_own on public.favorites
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and exists (select 1 from public.tutors t where t.id = tutor_id and t.status = 'approved')
  );

create policy favorites_delete_own on public.favorites
  for delete to authenticated
  using (student_id = (select auth.uid()));
