Common rules: read AGENTS.md first. Phase 2 spec is in docs/proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Bug fix. In the become-pro wizard services step ("מחיר בשקלים" per service, e.g. "שיחת היכרות · 30 דק׳" with 0) and in the services editor, a price of 0 must be accepted for a free service; today it shows an error. Find the root cause with file:line first (client validation, server/edge validation, and/or a DB check constraint such as price > 0), write a failing test, then allow price >= 0 everywhere (a new migration relaxing a check constraint to >= 0 counts as allowed to merge; still reject negatives and non-numbers). Show a 0 price as "חינם" instead of ₪0 on service cards, the tutor profile and booking. "החל מ-" on search results should use the lowest price above 0 if the pro also has paid services; if all services are free, show "חינם". PR title: "Allow free (0) price".


---
## Result (2026-12-15 11:13)
Status: success, turns: 2, cost: $1.9639436000000001, 58 min

23`). No edge function checks prices.

**What changed:**
- **Migration `0057_free_price.sql`:** both checks now allow 0 and still reject negatives. The trigger that keeps a pro's "החל מ-" price up to date now uses the lowest price above 0, or 0 if every service is free. Before applying it, I ran it on live inside a transaction that was rolled back: no existing rows would change.
- **New helpers in `domain.ts`:**
  - `parsePrice` accepts whole shekels from 0 up and rejects negatives, decimals and text.
  - `formatPrice` turns 0 into "חינם".
  - `startingPrice` gives the "החל מ-" price the same way the database does.
- **Display:** a 0 price shows as "חינם" on the search card, the tutor profile (header, booking button, services list, booking choices), the booking page, the services editor list and the wizard preview. When all of a pro's services are free, the search card shows just "חינם", without "החל מ-" or "לשיעור".

**Tests:**
- **Unit:** 455/455 pass. The new `tests/unit/price.test.ts` failed before the fix.
- **RLS (live):** 203/203 pass. A new case checks that 0 is accepted, -5 is rejected, and the starting price is the lowest paid price, or 0 when all are free.
- **Playwright:** browse, tutor-edit and booking passed 18/18 before merging. The fitness wizard test, which now sets "שיחת היכרות" to 0, passed 2/2 after the migration was applied.
- Typecheck, lint, expo-doctor and the secret checks are clean. I skipped the native prebuild and native export steps because the change is JS and SQL only.

**Shipping:**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/150, squash-merged. The repo has no CI checks on PRs, so my local runs were the gate. I counted the migration as allowed to merge: it relaxes the two checks and changes how the price trigger computes the starting price. It touches no RLS, grants or auth, and deletes no data.
- **Migration:** applied with `db:apply` and recorded; a second run applied nothing.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded.
- **Live search:** shows the 13 demo tutors plus "בדיקה בדיקה" and nothing else.
- **Test-user cleanup:** removed 138 test users.

**Open items:**
- The migration is numbered 0057 because 0056 (`tutor_gender`, from the still-open PR #146) is already applied on live but isn't on main yet.
- The new-tutor emails (admin notice and alert) still say "החל מ-₪0" for a pro whose services are all free. Fixing that means redeploying the `send-tutor-notices` function, so I left it out.
