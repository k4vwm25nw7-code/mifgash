-- is_test tutors were hidden from admins only in app code (0077): the is_admin()
-- branch of the tutors and bookings read policies returned every row. Admins
-- now follow the same rule as everyone else: an is_test tutor (and its lessons)
-- is readable by its own login, a party to the lesson, a localhost Origin (the
-- e2e runner) and a 0036 throwaway login. service_role bypasses RLS, so test
-- cleanup is unchanged. No rows change.

-- True only for an admin caller who must not see this tutor's rows. Other
-- callers always get false, so it tells them nothing about is_test.
create or replace function public.tutor_hidden_from_admin(p_tutor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
    and exists (select 1 from public.tutors t where t.id = p_tutor and t.is_test)
    and not public.test_tutors_visible()
    and not public.caller_is_throwaway_test();
$$;

revoke all on function public.tutor_hidden_from_admin(uuid) from public, anon;
grant execute on function public.tutor_hidden_from_admin(uuid) to authenticated;

alter policy tutors_select_authenticated on public.tutors
  using (
    (
      status = 'approved'
      and (not is_test or (select public.test_tutors_visible()) or (select public.caller_is_throwaway_test()))
      and (public.tutor_is_listable(id) or public.caller_has_booking_with(id))
    )
    or id = (select auth.uid())
    or (
      (select public.is_admin())
      and (not is_test or (select public.test_tutors_visible()) or (select public.caller_is_throwaway_test()))
    )
  );

alter policy bookings_select_party_or_admin on public.bookings
  using (
    public.can_access_student(student_profile_id)
    or tutor_id = (select auth.uid())
    or ((select public.is_admin()) and not public.tutor_hidden_from_admin(tutor_id))
  );
