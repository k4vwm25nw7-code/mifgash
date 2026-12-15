Common rules: read AGENTS.md first. Phase 2 spec is in docs/proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Test hardening only, no product changes. Run the FULL test suite (tsc, lint, npm test, all Playwright specs with --workers=1, all RLS/DB tests). Fix any flaky or failing tests (root cause first, file:line). Add missing tests for the newest features (fitness filters, sports subjects, levels, gender filter, packages, share link) where coverage is thin. PR title: "Test hardening".


---
## Result (2026-12-15 15:34)
Status: success, engine: $e, turns: n/a, cost: n/a, 38 min

I'll start from the repo rules and the phase 2 spec, then run the full suite and harden only the tests that fail or lack coverage.Coverage is thin on share fallbacks, sports-subject quoting, shared fitness levels, and punch-card bounds. I’ll lock those in with tests, then run the full suite.The suite’s three failures were a stale filter label and a favorites load race. Those are fixed and re-ran clean. I’ll commit and open the PR.Test hardening is on main. No product code and no migration.

**What changed.** Unit tests now cover fitness subject and level filters (shared levels, sports names with a slash or an apostrophe), punch-card bounds, the “free this week” chip staying out of saved alerts, and share-link fallbacks. End-to-end fixes: the filter sheet’s subject section is `מקצוע או תחום` (`tests/e2e/bagrut-units.spec.mjs:56`, `tests/e2e/tutor-alerts.spec.mjs:15`), the tutor-profile heart waits for a successful favorites load before saving (`tests/e2e/favorites.spec.mjs:73`), and the client-card share button covers copy and failure.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/154  
**Merged:** yes (squash). No migration, and the PR had no failing checks.

**Migration applied:** no.

**Tests**
- `tsc` and `expo lint`: pass
- `npm test`: 480 passed, 0 failed
- Playwright `--workers=1`: 82 tests. First full run: 69 passed, 3 failed, 10 skipped behind those failures. After the fixes, those files re-ran: 15 passed
- `npm run test:rls`: 205 passed, 0 failed

**Deploy:** “Deploy to Cloudflare Pages” on main succeeded (run 49551667012).

**Live search:** 14 approved listable tutors: the 13 demo profiles plus Gilad `בדיקה בדיקה` (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `npm run cleanup:test-users` deleted 0 users.

**Open:** the gender filter is still only on PR #146, so it is not covered here.The full Playwright run failed on three specs (a stale filter label and a favorites load race). Those files were fixed and re-ran clean: 15 passed. The RLS suite passed (205), and the Cloudflare Pages deploy on main finished successfully.
