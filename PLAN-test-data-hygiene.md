# PLAN: test-data hygiene guard + approval guard (backlog B-1, B-15 DB part)

## Goal
Leaked throwaway test users can never stay on the live site for more than ~3 hours, and an admin cannot approve a tutor who has no lesson types.

## Non-goals
No UI changes (the TutorCard heart and copy are a separate batch). No changes to demo tutors or seed. No storage cleanup in SQL (direct deletes on storage.objects are blocked by Supabase; scripts/cleanup-test-users.mjs keeps removing avatars).

## Acceptance criteria
1. New migration `supabase/migrations/0021_cleanup_stale_test_users.sql` (0020 is reserved by a parallel account-deletion branch; do not create 0020):
   - `public.cleanup_stale_test_users() returns integer`, `security definer`, `set search_path = ''`, schema-qualified names. It deletes from `auth.users` only rows whose `email` matches EXACTLY `^test-(e2e|student|tutor|admin)-[0-9a-f-]{36}@example\.com$` (the same regex as scripts/cleanup-test-users.mjs, anchored, case-sensitive) AND `created_at < now() - interval '2 hours'` AND that have no `public.tutors` row with `is_demo = true`. Returns the number deleted. (Deleting the auth user cascades to profiles, tutors, bookings, families, favorites; verified FK actions are cascade/set null.)
   - `revoke all on function ... from public, anon, authenticated;` (only postgres/cron runs it).
   - pg_cron job `cleanup-stale-test-users`, hourly (`17 * * * *`), running `select public.cleanup_stale_test_users();`. Unschedule an existing job of the same name first (same pattern as 0016). No secret, no network call.
2. New migration `supabase/migrations/0022_approve_requires_lesson_type.sql`: `create or replace` `public.admin_set_tutor_status` keeping today's body and checks exactly (copy the latest definition from the migrations, find which file last defines it), adding: when `p_status = 'approved'` and no `public.lesson_types` row exists for the tutor, raise `'tutor has no lesson types'` with errcode `23514`. Keep grants/revokes identical.
3. `src/app/admin.tsx`: when approval fails with that error, show a clear Hebrew message ("אי אפשר לאשר מורה בלי סוג שיעור. המורה צריך/ה להוסיף סוג שיעור ומחיר בעמוד הזמינות.") instead of the generic "העדכון נכשל." (map by error code 23514 + message in `src/lib/api.ts` or admin.tsx; smallest change).
4. Tests updated so nothing approves a tutor without a lesson type through the RPC: `tests/rls/rls.test.mjs` (add a lesson type before each RPC approval that must succeed) and `tests/e2e/global-setup.mjs` (give the pending music tutor a lesson type so music-admin approval still works). Add RLS cases: (a) approving a tutor without a lesson type fails with 23514; (b) anon and authenticated cannot execute `cleanup_stale_test_users` (error); (c) a static check in a unit test that the regex inside 0021 equals the one in scripts/cleanup-test-users.mjs (read both files, extract, compare).
5. README: one short paragraph under Tests on the hourly cleanup job and how to disable it (`select cron.unschedule('cleanup-stale-test-users');`). AGENTS.md: one line in Database rules about the job and the approval rule.

## Files
supabase/migrations/0021_cleanup_stale_test_users.sql (new), supabase/migrations/0022_approve_requires_lesson_type.sql (new), src/app/admin.tsx, src/lib/api.ts (only if needed), tests/rls/rls.test.mjs, tests/e2e/global-setup.mjs, tests/unit/cleanupRegex.test.ts (new), README.md, AGENTS.md.

## Verify
npx tsc --noEmit && npx expo lint && npm test && npm run build:web && npm run check-secrets
Do NOT run db:apply, test:rls or test:e2e (the coordinator runs them against the live project at merge time).
