-- Follow-up to 0078: the child rows of an is_test tutor were still readable by
-- an admin (the is_admin() branch of lesson_types, availability_rules,
-- time_off, tutor_private, tutor_rejection_reasons, profiles and
-- content_reports), and payment details and favorites by any login that had a
-- lesson with or a favorite of that tutor. They now follow the tutors rule: an
-- is_test tutor's rows are readable by its own login, a localhost Origin (the
-- e2e runner) and a 0036 throwaway login. Bookings keep the 0078 rule (both
-- lesson parties). Reviews already go through the tutors policy, so 0078 hides
-- them. Owner-only tables (tutor_students, series, entries, marks) and the
-- service role are unchanged. No rows change.

-- True when the caller must not read rows of this tutor: an is_test tutor that
-- is not the caller, outside the e2e runner and the throwaway logins.
create or replace function public.tutor_rows_hidden(p_tutor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_tutor is distinct from (select auth.uid())
    and exists (select 1 from public.tutors t where t.id = p_tutor and t.is_test)
    and not public.test_tutors_visible()
    and not public.caller_is_throwaway_test();
$$;

revoke all on function public.tutor_rows_hidden(uuid) from public, anon;
grant execute on function public.tutor_rows_hidden(uuid) to authenticated;

-- A report belongs to an is_test tutor when that tutor sent it or when it
-- targets the tutor, one of its reviews or one of its lessons. Like
-- tutor_hidden_from_admin, false for every caller that is not an admin.
create or replace function public.content_report_hidden_from_admin(
  p_reporter uuid,
  p_target_type text,
  p_target_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
    and (
      public.tutor_hidden_from_admin(p_reporter)
      or public.tutor_hidden_from_admin(
        case p_target_type
          when 'tutor' then p_target_id
          when 'review' then (select r.tutor_id from public.reviews r where r.id = p_target_id)
          when 'booking' then (select b.tutor_id from public.bookings b where b.id = p_target_id)
        end
      )
    );
$$;

revoke all on function public.content_report_hidden_from_admin(uuid, text, uuid) from public, anon;
grant execute on function public.content_report_hidden_from_admin(uuid, text, uuid) to authenticated;

alter policy lesson_types_select_authenticated on public.lesson_types
  using (
    tutor_id = (select auth.uid())
    or ((select public.is_admin()) and not public.tutor_hidden_from_admin(tutor_id))
    or exists (select 1 from public.tutors t where t.id = lesson_types.tutor_id and t.status = 'approved')
  );

alter policy availability_rules_select_authenticated on public.availability_rules
  using (
    tutor_id = (select auth.uid())
    or ((select public.is_admin()) and not public.tutor_hidden_from_admin(tutor_id))
    or exists (select 1 from public.tutors t where t.id = availability_rules.tutor_id and t.status = 'approved')
  );

alter policy time_off_select_authenticated on public.time_off
  using (
    tutor_id = (select auth.uid())
    or ((select public.is_admin()) and not public.tutor_hidden_from_admin(tutor_id))
    or exists (select 1 from public.tutors t where t.id = time_off.tutor_id and t.status = 'approved')
  );

alter policy tutor_private_select on public.tutor_private
  using (
    tutor_id = (select auth.uid())
    or ((select public.is_admin()) and not public.tutor_hidden_from_admin(tutor_id))
    or (
      exists (
        select 1
        from public.bookings b
        where b.tutor_id = tutor_private.tutor_id
          and public.can_access_student(b.student_profile_id)
          and b.status = 'confirmed'
      )
      and not public.tutor_rows_hidden(tutor_id)
    )
  );

alter policy tutor_rejection_reasons_select on public.tutor_rejection_reasons
  using (
    tutor_id = (select auth.uid())
    or ((select public.is_admin()) and not public.tutor_hidden_from_admin(tutor_id))
  );

-- profiles.id is the login; for a tutor it is also tutors.id.
alter policy profiles_select_own_or_admin on public.profiles
  using (
    id = (select auth.uid())
    or ((select public.is_admin()) and not public.tutor_hidden_from_admin(id))
  );

alter policy content_reports_admin_select on public.content_reports
  using (
    (select public.is_admin())
    and not public.content_report_hidden_from_admin(reporter_id, target_type, target_id)
  );

alter policy favorites_select_accessible on public.favorites
  using (
    public.can_access_student(student_profile_id)
    and not public.tutor_rows_hidden(tutor_id)
  );
