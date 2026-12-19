# Shorten intro fade to 200ms and remove block button from student lesson cards
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.

Make both changes, verify them, commit on a branch, push, open a PR, wait for `pr-checks.yml` to pass, and squash-merge to `main`. Do NOT stop before committing, opening the PR, and merging.

1. In `src/lib/intro.ts`, change `introMotion.exitMs` from `300` to `200`, and update `tests/unit/intro.test.ts` (e.g. `introDurationMs` 2070 -> 1970).
2. In `src/app/(tabs)/my-bookings.tsx`, remove the `block` prop from `<ContentActions>` on both upcoming and past student lesson cards (and remove unused `setTutorBlocked` / block state if nothing else uses it in `my-bookings.tsx`). Keep blocking on `src/app/tutor.tsx` and keep `report` on booking notes. Update any test that expected the block button in `my-bookings`.

Run `npx tsc --noEmit`, `npx expo lint`, and `npm test`, then commit, push, open PR, ensure `pr-checks.yml` passes, and merge.


---
## Result (2026-12-19 12:40, lane, claude, attempt 1)
Status: success, engine: claude, turns: 25, cost: $0.7159019999999999, 6 min

Both changes are merged to `main` (PR #322, squash) and deployed: the deploy workflow ran green and published to both Cloudflare Pages projects. One gap: I didn't run the end-to-end test I rewrote (`tests/e2e/unblock-button.spec.mjs`), and pr-checks doesn't include end-to-end tests, so that test hasn't run anywhere yet.

1. **Intro fade:** `introMotion.exitMs` is now 200 instead of 300 in `src/lib/intro.ts`. The unit test now expects `introDurationMs` of 1970.
2. **Student lesson cards:** I removed the `block` prop from `<ContentActions>` on both upcoming and past cards in `src/app/(tabs)/my-bookings.tsx`, along with the `setTutorBlocked` helper that only those cards used. Reporting a booking note still works. Blocking is unchanged on `tutor.tsx` and on the tutor dashboard.
3. **Test update:** the only test that relied on the student's block button was `tests/e2e/unblock-button.spec.mjs`. It now has two parts:
   - It checks that a student's lesson card shows no "חסימה" button.
   - It checks the block/unblock toggle from the tutor dashboard instead: the tutor blocks the student on the pending request and then removes the block.

**Checks:**
- Locally: `npx tsc --noEmit` and `npx expo lint` passed, and `npm test` passed all 766 tests.
- `pr-checks.yml` passed on the branch, which was already up to date with `origin/main`, so no rebase or rerun was needed.
- There are no migrations.

I committed under the `github-actions[bot]` identity because git had no author set on the runner.
