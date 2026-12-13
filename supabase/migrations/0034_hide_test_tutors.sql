-- Test tutors (throwaway e2e/RLS users) must never be listed publicly, even while a test run is in progress.
-- tutors.is_test is set from the owner's email (public.is_throwaway_test_email, migration 0030).
-- Test tutors are visible only to requests whose Origin is a localhost page (the e2e runs) or to node
-- test clients that send a localhost Origin (anonClient). Every other request, including the live site,
-- native apps and clients without an Origin, never sees them.

alter table public.tutors
  add column is_test boolean not null default false;

create or replace function public.tutors_set_is_test()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.is_test := public.is_throwaway_test_email((select u.email from auth.users u where u.id = new.id));
  return new;
end;
$$;

revoke all on function public.tutors_set_is_test() from public, anon, authenticated;

create trigger tutors_set_is_test
  before insert on public.tutors
  for each row execute function public.tutors_set_is_test();

update public.tutors t
set is_test = true
from auth.users u
where u.id = t.id
  and public.is_throwaway_test_email(u.email);

-- True only for requests from a localhost page or a node test client that sends a localhost Origin.
create or replace function public.test_tutors_visible()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'origin', '')
    ~ '^http://(localhost|127\.0\.0\.1)(:[0-9]+)?$';
$$;

revoke all on function public.test_tutors_visible() from public;
grant execute on function public.test_tutors_visible() to anon, authenticated;

drop policy tutors_select_approved_anon on public.tutors;
create policy tutors_select_approved_anon on public.tutors
  for select to anon
  using (status = 'approved' and (not is_test or (select public.test_tutors_visible())));

drop policy tutors_select_authenticated on public.tutors;
create policy tutors_select_authenticated on public.tutors
  for select to authenticated
  using (
    (status = 'approved' and (not is_test or (select public.test_tutors_visible())))
    or id = (select auth.uid())
    or (select public.is_admin())
  );

-- Security definer readers bypass RLS, so they repeat the same visibility rule.
create or replace function public.tutors_available_on(p_day date)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id
  from public.tutors t
  where t.status = 'approved'
    and (not t.is_test or public.test_tutors_visible())
    and exists (
      select 1
      from public.lesson_types lt
      cross join lateral public.free_slots_at(t.id, lt.id, p_day, now()) s
      where lt.tutor_id = t.id
    );
$$;

create or replace function public.tutor_busy(p_tutor uuid, p_from timestamptz, p_to timestamptz)
returns table (busy_from timestamptz, busy_to timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select lower(b.blocked), upper(b.blocked)
  from public.bookings b
  join public.tutors t on t.id = b.tutor_id
  where b.tutor_id = p_tutor
    and b.status in ('pending', 'confirmed')
    and (
      (t.status = 'approved' and (not t.is_test or public.test_tutors_visible()))
      or t.id = (select auth.uid())
      or public.is_admin()
    )
    and p_to - p_from <= interval '62 days'
    and b.blocked && tstzrange(p_from, p_to)
  order by 1;
$$;

create or replace function public.tutor_stats()
 RETURNS TABLE(tutor_id uuid, review_count integer, rating_avg numeric, completed_lessons integer, students integer, next_free_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      and (not t.is_test or public.test_tutors_visible())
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
$function$;

-- Bookings are written only by the security definer create_booking, so a trigger guards inserts.
create or replace function public.bookings_reject_hidden_test_tutor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Server-side writers (service role, cron, migrations) are not public requests.
  if coalesce((select auth.role()), 'service_role') = 'service_role' then
    return new;
  end if;
  if exists (select 1 from public.tutors t where t.id = new.tutor_id and t.is_test)
     and not public.test_tutors_visible() then
    raise exception 'slot not available: tutor is not approved' using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function public.bookings_reject_hidden_test_tutor() from public, anon, authenticated;

create trigger bookings_reject_hidden_test_tutor
  before insert on public.bookings
  for each row execute function public.bookings_reject_hidden_test_tutor();
