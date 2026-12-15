Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Implement section 3 "כרטיסייה על כרטיס התלמיד" of docs/proposals/pro-ops-proposal.md (read the whole doc first). On a regular student card, an optional punch-card counter ("נשארו 2 מתוך 10") with manual + / - buttons and a reset/new card action; no automatic decrement. Show a subtle hint when 1 or 0 remain. Reuse the display-only packages from PR #152 for the default size where it fits. Additive only (new columns/table + RPC, RLS per existing patterns). PR title: "Punch-card counter on student card".


---
## Result (2026-12-15 21:26)
Status: success, engine: $e, turns: n/a, cost: n/a, 48 min

I'll start by reading the proposal and the existing student-card code so the punch-card counter matches the spec and current patterns.Section 3 is a manual punch-card on the regular student card. I’ll look at the student card, the display-only packages, and how similar tutor-only writes are locked down.The counter stays manual: a private balance on the student, changed only with plus, minus, and a new card. I’ll reuse a lesson-type package as the starting size when there’s a single match.A regular student card now has an optional punch counter the tutor steps by hand. Attendance does not change it, and no payment method is required.

- The line reads **נשארו 2 מתוך 10** (singular when one remains), with **+** / **−**, **כרטיסייה חדשה** (back to the full size), and remove.
- A short hint appears at 1 or 0. When 2 or fewer remain, that student is also listed on the month summary.
- The starting size is a display-only lesson package only when one size fits.
- `punch_size` and `punch_remaining` are nullable. Writes go only through `set_student_punch`. Existing `tutor_students` policies are unchanged.

PR: https://github.com/k4vwm25nw7-code/mifgash/pull/162  
Merged: **yes** (additive columns and RPC only; no pull-request checks were configured, and the tests below passed).  
Migration: **yes** — `0062_student_punch` is in `schema_migrations`. A second `db:apply` applied nothing.

Tests: `tsc` pass, `expo lint` pass, `npm test` **510 pass / 0 fail**, RLS **218 pass / 0 fail**, Playwright `tutor-students` **3 pass / 0 fail**.  
Deploy to Cloudflare Pages on main: **success** (run 49626690727).  
Public search: **14** tutors — the 13 demos plus **בדיקה בדיקה** (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted **0** users. Nothing left open.The live RLS suite finished successfully: **218 passed, 0 failed**, including the punch-card cases. That result is already in the merged pull request.
