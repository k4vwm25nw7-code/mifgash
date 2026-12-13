-- Follow-up to 0034: node test clients on branches that predate 0034 send no localhost Origin, so their
-- signInAs sessions could not book or read test tutors. A signed-in throwaway test login (same email
-- pattern) may also see and book test tutors. Real logins and anonymous visitors on the live site still cannot.

create or replace function public.caller_is_throwaway_test()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.is_throwaway_test_email((select u.email from auth.users u where u.id = (select auth.uid()))),
    false
  );
$$;

revoke all on function public.caller_is_throwaway_test() from public;
grant execute on function public.caller_is_throwaway_test() to anon, authenticated;

drop policy tutors_select_authenticated on public.tutors;
create policy tutors_select_authenticated on public.tutors
  for select to authenticated
  using (
    (status = 'approved'
      and (not is_test or (select public.test_tutors_visible()) or (select public.caller_is_throwaway_test())))
    or id = (select auth.uid())
    or (select public.is_admin())
  );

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
    and (not t.is_test or public.test_tutors_visible() or public.caller_is_throwaway_test())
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
      (t.status = 'approved' and (not t.is_test or public.test_tutors_visible() or public.caller_is_throwaway_test()))
      or t.id = (select auth.uid())
      or public.is_admin()
    )
    and p_to - p_from <= interval '62 days'
    and b.blocked && tstzrange(p_from, p_to)
  order by 1;
$$;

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
     and not public.test_tutors_visible()
     and not public.caller_is_throwaway_test() then
    raise exception 'slot not available: tutor is not approved' using errcode = '22023';
  end if;
  return new;
end;
$$;

CREATE OR REPLACE FUNCTION public.tutor_stats()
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
      and (not t.is_test or public.test_tutors_visible() or public.caller_is_throwaway_test())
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
