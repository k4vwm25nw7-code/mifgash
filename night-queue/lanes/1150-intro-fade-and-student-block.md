MODEL: sonnet
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
AFTER: 1120-product-fixes-batch

# Shorten intro fade to 200ms and remove block button from student lesson cards

1. In `src/lib/intro.ts`, change `introMotion.exitMs` from `300` to `200` (update any unit test asserting `exitMs` or `introDurationMs` if needed).
2. In `src/app/(tabs)/my-bookings.tsx`, remove the `block` action from `<ContentActions>` on both upcoming and past student lesson cards (pass `block={null}` or omit `block` so "חסימה" no longer appears on student lesson cards; keep blocking on the pro profile screen `src/app/tutor.tsx` and keep report on booking notes if present). Update any unit/E2E test that expected the block button inside `my-bookings`.

Verify with `npx tsc --noEmit`, `npx expo lint`, and `npm test`.
