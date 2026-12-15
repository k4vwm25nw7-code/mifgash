Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Implement section 1 "מעטפת החודש" of docs/proposals/pro-ops-proposal.md (read the whole doc first). A monthly summary in the pro dashboard: lessons this month and expected/marked ₪ income, counting BOTH app bookings and regular lessons, using the marks from brief 11 (paid cash / Bit / PayBox, unpaid/unmarked, no-show) with a list of "not marked yet" so the pro can close the month in one screen; month switcher. Fix tutorMonthStats so it includes regular lessons. Additive only. PR title: "Monthly summary for pros".


---
## Result (2026-12-15 20:38)
Status: success, engine: $e, turns: n/a, cost: n/a, 21 min

I'll start by reading the proposal and the current dashboard/month-stats code so the monthly summary matches the spec.The proposal wants one Israel-month screen that mixes app bookings and regular lessons, with income and unmarked rows. I'll look at how marks and the dashboard already work.The month summary can be computed from bookings, regular lessons, and the existing payment marks. I'll extend that counting and put it on the dashboard with a month switcher.The month title belongs with the other Israel-time helpers so the unit tests can load it. I'll move it there.The month list and the history card were both exposing the same “סימון השיעור” control, so the history test matched two of them. I’ll give the summary row its own name.The tutor dashboard now has a monthly summary. It is on main and deployed.

**What changed.** One Israel month on the tutor dashboard counts app bookings and regular lessons together: lessons, students, no-shows, and cancellations. The shekel total uses each lesson type's price. A lesson with no type is counted under "בלי מחיר" and is left out of the sum. "סומן כשולם" is what was marked cash, Bit, or PayBox. Ended lessons that are still unmarked are listed on the same screen and can be marked there. A month switcher moves back through earlier months. No schema change.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/161  
**Merged:** yes. No migration, and the pull request had no failing checks.  
**Migration applied:** no.

**Tests:** `tsc` and `expo lint` passed. Unit tests: 504 passed, 0 failed. Playwright: `lessons.spec.mjs` 10 passed, `tutor-students.spec.mjs` 2 passed. No RLS run, because there was no migration.

**Deploy:** "Deploy to Cloudflare Pages" on main succeeded (run 49616833332). Public search shows 14 tutors: the 13 demo tutors and Gilad's profile "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted 0 users.

**Open:** nothing.
