-- One statement that deletes a tutor and the student family on the other side
-- of its bookings or reviews (cleanup_stale_test_users, or delete_my_account of
-- a tutor whose own family booked it) failed with 23503: the student side's
-- SET NULL updates the booking/review row, and PostgreSQL re-checks that row's
-- tutor and lesson type FKs before their own SET NULL / CASCADE has run.
-- Deferring the checks to commit lets every referential action settle first.
-- Targets and ON DELETE actions are unchanged. Check: scripts/cleanup-fk-check.sql.

alter table public.bookings
  drop constraint bookings_tutor_id_fkey,
  add constraint bookings_tutor_id_fkey
    foreign key (tutor_id) references public.tutors (id) on delete set null
    deferrable initially deferred,
  drop constraint bookings_student_profile_id_fkey,
  add constraint bookings_student_profile_id_fkey
    foreign key (student_profile_id) references public.student_profiles (id) on delete set null
    deferrable initially deferred,
  drop constraint bookings_booked_by_fkey,
  add constraint bookings_booked_by_fkey
    foreign key (booked_by) references public.profiles (id) on delete set null
    deferrable initially deferred,
  drop constraint bookings_lesson_type_id_fkey,
  add constraint bookings_lesson_type_id_fkey
    foreign key (lesson_type_id) references public.lesson_types (id) on delete set null
    deferrable initially deferred;

alter table public.reviews
  drop constraint reviews_tutor_id_fkey,
  add constraint reviews_tutor_id_fkey
    foreign key (tutor_id) references public.tutors (id) on delete cascade
    deferrable initially deferred,
  drop constraint reviews_student_profile_id_fkey,
  add constraint reviews_student_profile_id_fkey
    foreign key (student_profile_id) references public.student_profiles (id) on delete set null
    deferrable initially deferred,
  drop constraint reviews_student_id_fkey,
  add constraint reviews_student_id_fkey
    foreign key (student_id) references public.profiles (id) on delete set null
    deferrable initially deferred;
