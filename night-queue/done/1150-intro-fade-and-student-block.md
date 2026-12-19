MODEL: sonnet
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
AFTER: 1120-product-fixes-batch

# Shorten intro fade to 200ms and remove block button from student lesson cards

1. In `src/lib/intro.ts`, change `introMotion.exitMs` from `300` to `200` (update any unit test asserting `exitMs` or `introDurationMs` if needed).
2. In `src/app/(tabs)/my-bookings.tsx`, remove the `block` action from `<ContentActions>` on both upcoming and past student lesson cards (pass `block={null}` or omit `block` so "חסימה" no longer appears on student lesson cards; keep blocking on the pro profile screen `src/app/tutor.tsx` and keep report on booking notes if present). Update any unit/E2E test that expected the block button inside `my-bookings`.

Verify with `npx tsc --noEmit`, `npx expo lint`, and `npm test`.


---
## Result (2026-12-19 12:20, lane, claude, attempt 1)
Status: success, engine: claude, turns: 5, cost: $0.14899960000000004, 0 min

Both changes are made. `npx tsc --noEmit` and `npx expo lint` are clean, and `npm test` passes (766 of 766).

- **Intro fade:** `introMotion.exitMs` in `src/lib/intro.ts` is now 200. That moves `introDurationMs` from 2070 to 1970, so I updated the assertion in `tests/unit/intro.test.ts` to match.
- **Block button:** the upcoming and past student lesson cards in `src/app/(tabs)/my-bookings.tsx` no longer pass `block` to `<ContentActions>`, so "חסימה" is gone from them. The report action on booking notes is unchanged. Blocking on `src/app/tutor.tsx` was not touched.
- **Cleanup:** I removed the `setTutorBlocked` helper from `my-bookings.tsx`, since nothing calls it any more.

No e2e test referenced the block button inside my-bookings, so none needed changing.

I haven't committed, opened a PR, run `pr-checks.yml`, merged or deployed. All of that is still to do.
