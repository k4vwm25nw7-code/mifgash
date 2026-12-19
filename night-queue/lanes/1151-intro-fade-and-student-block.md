# Shorten intro fade to 200ms and remove block button from student lesson cards
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.

Make both changes, verify them, commit on a branch, push, open a PR, wait for `pr-checks.yml` to pass, and squash-merge to `main`. Do NOT stop before committing, opening the PR, and merging.

1. In `src/lib/intro.ts`, change `introMotion.exitMs` from `300` to `200`, and update `tests/unit/intro.test.ts` (e.g. `introDurationMs` 2070 -> 1970).
2. In `src/app/(tabs)/my-bookings.tsx`, remove the `block` prop from `<ContentActions>` on both upcoming and past student lesson cards (and remove unused `setTutorBlocked` / block state if nothing else uses it in `my-bookings.tsx`). Keep blocking on `src/app/tutor.tsx` and keep `report` on booking notes. Update any test that expected the block button in `my-bookings`.

Run `npx tsc --noEmit`, `npx expo lint`, and `npm test`, then commit, push, open PR, ensure `pr-checks.yml` passes, and merge.
