-- An approved tutor without a lesson type or without weekly hours has nothing to book, so the
-- public listing (anon and signed-in reads of tutors, and tutor_stats) leaves it out. It is
-- listed again as soon as it has both. The tutor itself and admins still read the row, and a
-- family with a lesson with the tutor (any status) still sees it on its lessons. Favorites of a
-- hidden tutor drop out of the favorites list (inner join) and a new one cannot be saved.
-- The latest tutors select policies are in 0034 (anon) and 0036 (authenticated); tutor_stats in 0036.
-- No data changes and no locks.

-- Security definer so the tutors policy does not go through the lesson_types and
-- availability_rules policies, which themselves read tutors.
create function public.tutor_is_listable(p_tutor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.lesson_types lt where lt.tutor_id = p_tutor)
    and exists (select 1 from public.availability_rules r where r.tutor_id = p_tutor);
$$;

revoke all on function public.tutor_is_listable(uuid) from public;
grant execute on function public.tutor_is_listable(uuid) to anon, authenticated;

-- True when the caller can access a student profile that has a booking with the tutor.
create function public.caller_has_booking_with(p_tutor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.bookings b
    where b.tutor_id = p_tutor
      and b.student_profile_id in (select public.my_student_ids())
  );
$$;

revoke all on function public.caller_has_booking_with(uuid) from public, anon;
grant execute on function public.caller_has_booking_with(uuid) to authenticated;

drop policy tutors_select_approved_anon on public.tutors;
create policy tutors_select_approved_anon on public.tutors
  for select to anon
  using (
    status = 'approved'
    and (not is_test or (select public.test_tutors_visible()))
    and public.tutor_is_listable(id)
  );

drop policy tutors_select_authenticated on public.tutors;
create policy tutors_select_authenticated on public.tutors
  for select to authenticated
  using (
    (status = 'approved'
      and (not is_test or (select public.test_tutors_visible()) or (select public.caller_is_throwaway_test()))
      and (public.tutor_is_listable(id) or public.caller_has_booking_with(id)))
    or id = (select auth.uid())
    or (select public.is_admin())
  );

-- Same as 0036 plus the listing rule (security definer bypasses RLS).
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
      and (not t.is_test or public.test_tutors_visible() or public.caller_is_throwaway_test())
      and public.tutor_is_listable(t.id)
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
