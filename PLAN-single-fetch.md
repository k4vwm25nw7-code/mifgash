# PLAN: single fetch for paged lists (backlog B-21)

## Goal
Browse (and every other paged list in src/lib/api.ts) does one request when all rows fit in the first page, instead of always asking for one extra empty page.

## Non-goals
No change to sort order, filters, columns, or PAGE_SIZE. No new dependencies.

## Acceptance criteria
1. Every "page until an empty page" loop in src/lib/api.ts (fetchAll helper, fetchLocalities, listBookings, any other) asks PostgREST for the exact count on the first request (`select(cols, { count: 'exact' })`) and stops once `all.length >= count` (or the page is empty, as a safety net). A server row cap below PAGE_SIZE still cannot truncate the list (keep paging until count is reached).
2. If count is null (should not happen), fall back to the current empty-page rule.
3. A small pure helper if needed, with unit tests in tests/unit/ covering: all rows in one page => 1 request; rows over two capped pages => 2 requests; empty table => 1 request. Use a fake page function, not the network.
4. No behaviour change for callers.

## Files
src/lib/api.ts, tests/unit/paging.test.ts (new, if a helper is added). Save this plan as PLAN-single-fetch.md (do not edit PLAN.md).

## Verify
npx tsc --noEmit && npx expo lint && npm test && npx expo export -p web --clear && npm run check-secrets
Do NOT run test:e2e, test:rls, seed or db:apply.
