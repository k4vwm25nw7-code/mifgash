-- Reviews per student profile (expand only). One review per profile and tutor;
-- every login that can access the profile edits it through upsert_review, an
-- admin can delete it, and it shows a snapshot of the student's first name.
--
-- The legacy client insert (tutor_id, student_id, rating, body) keeps working:
-- trigger reviews_fill_profile picks the profile. A later contract migration
-- revokes that insert and makes student_profile_id not null.
--
-- student_profile_id is on delete set null so reviews survive when profiles are
-- removed (anonymized to student_first_name 'תלמיד/ה'). What happens on
-- delete_my_account:
--   - the family's last login: profiles are deleted, reviews stay anonymized;
--   - a login while others remain: the review stays, student_id becomes null;
--   - a tutor: the tutor's reviews go with the tutor_id cascade.
--
-- tutor_stats() returns public per-tutor counts and averages for the search
-- sort; no ids other than the tutor's, no names, no booking times.
-- No new locks: upsert_review touches only the review row.

-- Columns and constraints -------------------------------------------------------

alter table public.reviews
  add column student_profile_id uuid references public.student_profiles (id) on delete set null,
  add column student_first_name text not null default 'תלמיד/ה'
    check (char_length(student_first_name) between 1 and 60),
  add column updated_at timestamptz;

-- Wider than the old 300, so the old client is unaffected.
alter table public.reviews drop constraint reviews_body_check;
alter table public.reviews add constraint reviews_body_check check (char_length(body) <= 500);

-- A review survives when one login of the family deletes its account; dropping
-- the one-per-login rule lets a parent review a tutor for two children.
alter table public.reviews
  alter column student_id drop not null,
  drop constraint reviews_student_id_fkey,
  add constraint reviews_student_id_fkey
    foreign key (student_id) references public.profiles (id) on delete set null,
  drop constraint reviews_tutor_id_student_id_key;

create unique index reviews_profile_tutor_key
  on public.reviews (student_profile_id, tutor_id) where student_profile_id is not null;
create index reviews_tutor_idx on public.reviews (tutor_id);

-- Helpers ------------------------------------------------------------------------

-- The first word of a profile name; the default name, or nothing, gives 'תלמיד/ה'.
create function public.review_first_name(p_name text)
returns text
language sql
immutable
security definer
set search_path = ''
as $$
  select coalesce(left((regexp_match(btrim(coalesce(p_name, '')), '\S+'))[1], 60), 'תלמיד/ה');
$$;

-- The profile a login may still review the tutor for: the one of the latest
-- confirmed, ended lesson with that tutor among the profiles the login can
-- access (parent: the family; child: its own) that have no review of the tutor.
create function public.review_profile_for(p_login uuid, p_tutor uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select b.student_profile_id
  from public.bookings b
  join public.student_profiles sp on sp.id = b.student_profile_id
  join public.family_members m on m.family_id = sp.family_id
  where m.user_id = p_login
    and (m.role = 'parent' or m.student_profile_id = sp.id)
    and b.tutor_id = p_tutor
    and b.status = 'confirmed'
    and b.ends_at < now()
    and not exists (
      select 1 from public.reviews r
      where r.student_profile_id = b.student_profile_id and r.tutor_id = p_tutor
    )
  order by b.ends_at desc, b.id
  limit 1;
$$;

revoke all on function public.review_first_name(text) from public, anon, authenticated;
revoke all on function public.review_profile_for(uuid, uuid) from public, anon, authenticated;

-- Backfill: the newest review per (profile, tutor) gets the profile; older
-- duplicates and rows without a match stay null (shown, not editable).
with picked as (
  select r.id, r.tutor_id, r.created_at, public.review_profile_for(r.student_id, r.tutor_id) as profile_id
  from public.reviews r
),
ranked as (
  select p.id, p.profile_id,
         row_number() over (partition by p.profile_id, p.tutor_id order by p.created_at desc, p.id desc) as n
  from picked p
  where p.profile_id is not null
)
update public.reviews r
set student_profile_id = k.profile_id,
    student_first_name = public.review_first_name(sp.name)
from ranked k
join public.student_profiles sp on sp.id = k.profile_id
where r.id = k.id and k.n = 1;

-- Legacy insert path ------------------------------------------------------------

create function public.reviews_fill_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
begin
  v_profile := public.review_profile_for(new.student_id, new.tutor_id);
  if v_profile is null then
    raise exception 'no lesson to review' using errcode = '42501';
  end if;
  new.student_profile_id := v_profile;
  new.student_first_name := (
    select public.review_first_name(sp.name) from public.student_profiles sp where sp.id = v_profile
  );
  return new;
end;
$$;

create trigger reviews_fill_profile
  before insert on public.reviews
  for each row
  when (new.student_profile_id is null)
  execute function public.reviews_fill_profile();

revoke all on function public.reviews_fill_profile() from public, anon, authenticated;

-- FK on delete set null clears student_profile_id; RI fires row triggers, so
-- anonymize the public name on the same update.
create function public.reviews_anonymize_on_profile_drop()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.student_profile_id is null and old.student_profile_id is not null then
    new.student_first_name := 'תלמיד/ה';
  end if;
  return new;
end;
$$;

create trigger reviews_anonymize_on_profile_drop
  before update on public.reviews
  for each row
  execute function public.reviews_anonymize_on_profile_drop();

revoke all on function public.reviews_anonymize_on_profile_drop() from public, anon, authenticated;

-- RPCs ---------------------------------------------------------------------------

-- Creates or edits the profile's review of the tutor. The server sets the name
-- snapshot and student_id (the first author; an edit keeps it).
create function public.upsert_review(p_student uuid, p_tutor uuid, p_rating integer, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_name text;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'sign in to review' using errcode = '42501';
  end if;
  if v_uid = p_tutor then
    raise exception 'cannot review yourself' using errcode = '42501';
  end if;
  if not public.can_access_student(p_student) then
    raise exception 'student not found' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.bookings b
    where b.tutor_id = p_tutor
      and b.student_profile_id = p_student
      and b.status = 'confirmed'
      and b.ends_at < now()
  ) then
    raise exception 'no lesson to review' using errcode = '42501';
  end if;
  if p_rating is null or p_rating not between 1 and 5 or char_length(v_body) > 500 then
    raise exception 'invalid review' using errcode = '22023';
  end if;

  select public.review_first_name(sp.name) into v_name
  from public.student_profiles sp where sp.id = p_student;

  insert into public.reviews (tutor_id, student_id, student_profile_id, rating, body, student_first_name)
  values (p_tutor, v_uid, p_student, p_rating, v_body, v_name)
  on conflict (student_profile_id, tutor_id) where student_profile_id is not null
  do update set rating = excluded.rating,
                body = excluded.body,
                student_first_name = excluded.student_first_name,
                updated_at = now()
  returning id into v_id;
  return v_id;
end;
$$;

-- The caller's reviews, for every profile it can access.
create function public.my_reviews()
returns table (id uuid, student_profile_id uuid, tutor_id uuid, rating smallint, body text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.student_profile_id, r.tutor_id, r.rating, r.body
  from public.reviews r
  where r.student_profile_id in (select public.my_student_ids());
$$;

-- One row per approved tutor: review count and average, completed lessons,
-- distinct students of those lessons, and the earliest free slot (any lesson
-- type), searched day by day for up to 14 days and stopping at the first day
-- with a slot.
create function public.tutor_stats()
returns table (
  tutor_id uuid,
  review_count integer,
  rating_avg numeric,
  completed_lessons integer,
  students integer,
  next_free_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_today date := (now() at time zone 'Asia/Jerusalem')::date;
  v_next timestamptz;
  r record;
begin
  for r in
    select t.id, t.horizon_days,
           coalesce(rv.n, 0) as n_reviews, rv.avg_rating,
           coalesce(bk.n, 0) as n_lessons, coalesce(bk.n_students, 0) as n_students
    from public.tutors t
    left join (
      select x.tutor_id, count(*)::integer as n, round(avg(x.rating), 2) as avg_rating
      from public.reviews x
      group by x.tutor_id
    ) rv on rv.tutor_id = t.id
    left join (
      select b.tutor_id, count(*)::integer as n, count(distinct b.student_profile_id)::integer as n_students
      from public.bookings b
      where b.status = 'confirmed' and b.ends_at < v_now
      group by b.tutor_id
    ) bk on bk.tutor_id = t.id
    where t.status = 'approved'
  loop
    v_next := null;
    for d in 0 .. least(r.horizon_days, 14) - 1 loop
      select min(s) into v_next
      from public.lesson_types lt
      cross join lateral public.free_slots_at(r.id, lt.id, v_today + d, v_now) s
      where lt.tutor_id = r.id;
      exit when v_next is not null;
    end loop;
    tutor_id := r.id;
    review_count := r.n_reviews;
    rating_avg := r.avg_rating;
    completed_lessons := r.n_lessons;
    students := r.n_students;
    next_free_at := v_next;
    return next;
  end loop;
end;
$$;

revoke all on function public.upsert_review(uuid, uuid, integer, text) from public, anon;
revoke all on function public.my_reviews() from public, anon;
revoke all on function public.tutor_stats() from public;
grant execute on function public.upsert_review(uuid, uuid, integer, text) to authenticated;
grant execute on function public.my_reviews() to authenticated;
grant execute on function public.tutor_stats() to anon, authenticated;

-- Grants and policies -----------------------------------------------------------
-- student_id and student_profile_id are never granted for select; there is no
-- update grant (edits go through upsert_review). The 0017 insert policy and
-- grant stay for the legacy client.

grant select (student_first_name, updated_at) on public.reviews to anon, authenticated;
grant delete on public.reviews to authenticated;

create policy reviews_delete_admin on public.reviews
  for delete to authenticated
  using ((select public.is_admin()));

-- Legacy insert: same rule as 0017, plus an explicit block on self-review
-- (tutor id equals the caller's auth uid).
drop policy reviews_insert_after_lesson on public.reviews;
create policy reviews_insert_after_lesson on public.reviews
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and reviews.tutor_id <> (select auth.uid())
    and exists (
      select 1 from public.bookings b
      where b.tutor_id = reviews.tutor_id
        and public.can_access_student(b.student_profile_id)
        and b.status = 'confirmed'
        and b.ends_at < now()
    )
  );

-- Per-student merge / empty checks (bodies from 0018_favorites, extended for reviews).

create or replace function public.student_profile_is_empty(p uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.bookings b where b.student_profile_id = p)
    and not exists (select 1 from public.favorites f where f.student_profile_id = p)
    and not exists (select 1 from public.reviews r where r.student_profile_id = p);
$$;

-- Of two reviews of the same tutor, the older one (by its last edit) is dropped.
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
  delete from public.reviews r
  using public.reviews o
  where o.tutor_id = r.tutor_id
    and ((r.student_profile_id = p_from and o.student_profile_id = p_into)
         or (r.student_profile_id = p_into and o.student_profile_id = p_from))
    and (coalesce(r.updated_at, r.created_at), r.id) < (coalesce(o.updated_at, o.created_at), o.id);
  update public.reviews set student_profile_id = p_into where student_profile_id = p_from;
end;
$$;

revoke all on function public.student_profile_is_empty(uuid) from public, anon, authenticated;
revoke all on function public.merge_student_profile(uuid, uuid) from public, anon, authenticated;
