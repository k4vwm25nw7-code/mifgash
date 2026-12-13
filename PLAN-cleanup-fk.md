# PLAN: fix FK failure when one statement deletes a tutor and a student family together

## Goal
Deleting auth.users rows that include both a tutor and the student/family on the other side of the same booking (or review) must succeed, both for the hourly cleanup_stale_test_users() and for delete_my_account().

## Root cause (verified on live in rollback-only probes)
- Deleting auth.users cascades to profiles -> tutors (and lesson_types) and to family_members. The AFTER DELETE trigger public.family_members_drop_empty_family() deletes the empty family (its body line 3: "delete from public.families ..."), families cascade to student_profiles.
- bookings.student_profile_id is "on delete set null" (0020_delete_account.sql). That RI action is an UPDATE of the booking row. PostgreSQL re-checks every FK of an updated row, including bookings_tutor_id_fkey and bookings_lesson_type_id_fkey, whose referenced tutor / lesson type was already deleted in this statement but whose own SET NULL action has not run on that row yet. Result: 23503 'insert or update on table "bookings" violates foreign key constraint "bookings_tutor_id_fkey"' (or bookings_lesson_type_id_fkey), CONTEXT family_members_drop_empty_family line 3.
- Same shape on reviews: the student_profile_id SET NULL (plus reviews_anonymize_on_profile_drop BEFORE UPDATE) re-checks reviews_tutor_id_fkey (on delete cascade, not null) -> 23503 on reviews.
- cleanup_stale_test_users (0021) deletes all stale test users in ONE delete statement, so a stale test tutor plus its stale test students hit this every hour.
- delete_my_account IS affected in one real case: a tutor login that is the last member of its family, whose family student profile has a booking with (or review of) that same tutor. Possible because create_booking only blocks tutor_id = booked_by, e.g. a child login in the tutor's family booked the tutor and later deleted its account (booked_by set null), leaving the tutor alone in the family. Reproduced with delete_my_account(): 23503 bookings_lesson_type_id_fkey.

## Decision
Make the affected FKs DEFERRABLE INITIALLY DEFERRED so RI actions and checks settle at end of statement/commit instead of failing on an intermediate row state. Constraint semantics (set null / cascade) stay the same. Do not delete dependent bookings in the delete paths: real account deletion must keep the other side's lesson history.
Constraints: bookings_tutor_id_fkey, bookings_student_profile_id_fkey, bookings_booked_by_fkey, bookings_lesson_type_id_fkey, reviews_tutor_id_fkey, reviews_student_profile_id_fkey, reviews_student_id_fkey.
Probe evidence (rollback only): with these 7 FKs deferred, deleting the 22 stale 17:33-17:36 UTC test users succeeds and removes their bookings; tutor+student pair with a review succeeds; delete_my_account for the tutor self-family booking case succeeds; student delete_my_account still leaves the booking with student_profile_id null and the review anonymized.

## Non-goals
- No change to which users cleanup selects, cron schedule, demo tutors, RLS, grants.
- No UI change.

## Acceptance criteria
1. New migration supabase/migrations/00NN_defer_booking_review_fks.sql recreates the 7 constraints above with identical references and ON DELETE actions, adding DEFERRABLE INITIALLY DEFERRED. Number NN = next free at writing time (live has 0028); it will be renumbered right before merge.
2. New rollback-only check scripts/cleanup-fk-check.sql (style of scripts/family-leave-check.sql, pg_temp helpers, throwaway users created inside the transaction) that:
   a. creates a test tutor (with lesson type) and test students with bookings between them, then deletes them in one "delete from auth.users where id in (...)" and asserts the users are gone and no booking of theirs remains with both parties;
   b. same with a review of the test tutor by a test student;
   c. creates a tutor whose own family profile has a booking with that tutor (booked_by null), calls delete_my_account() as that tutor, asserts success;
   d. asserts a normal student delete_my_account still keeps the tutor's booking with student_profile_id null;
   e. asserts the 7 constraints are deferrable and initially deferred;
   f. runs "set constraints all immediate" before the end so deferred checks are evaluated inside the transaction.
   Each failing assertion raises an exception.
3. Before the migration, (begin; migration; check; rollback) is not needed; instead the check alone on live (begin; check; rollback) FAILS with 23503 (evidence recorded), and (begin; migration; check; rollback) succeeds (HTTP 201).
4. Existing scripts/delete-account-check.sql and scripts/family-leave-check.sql still pass with the migration applied in a rolled-back transaction.
5. tsc, lint, unit tests pass. No live full Playwright or full RLS suite.
6. Migration is NOT applied to live by the writer.

## Files
- supabase/migrations/00NN_defer_booking_review_fks.sql (new)
- scripts/cleanup-fk-check.sql (new)
- AGENTS.md: one sentence noting the deferred FKs (optional, only if it fits existing DB notes).

## Verification
npx tsc --noEmit && npx expo lint && npm test
Post "begin;\n<check>\nrollback;" and "begin;\n<migration>\n<check>\nrollback;" etc. to the Management API with SUPABASE_ACCESS_TOKEN=$(cat ~/.config/supabase-coach/access-token) (never print it), via python like /tmp/q.py.

## Risks
- Deferred FK checks run at end of statement for initially deferred? No: INITIALLY DEFERRED checks at COMMIT. Functions that relied on immediate FK errors would change timing; inserts into bookings go through security definer RPCs that validate tutor/lesson type first. Review insert validates too. Note in review.
- Parallel workers add migrations; numbering fixed at merge.
