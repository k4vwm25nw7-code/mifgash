Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude

TASK: Automated end-to-end tests for every flow the app promises, then fix whatever breaks. Flows: pro signup + admin approval email; student signup; phone OTP sign-in (behind the flag; test the code path with mocked sends, no real SMS); search; booking and cancelling a lesson; reviews; account deletion; report and block (merged in #186; skip only if missing on main); every notification and its email fallback (assert queued/sent outbox rows, never message real people). For every failure: reproduce, root cause with file:line, failing test first, then the fix. Small PRs grouped by flow. Report a table: flow, test file, pass/fail, fix PR.


---
## Result (2026-12-16 23:30, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 40 min

d no product code needed a fix. The pull request is open and not merged, because GitHub Actions is refusing new jobs before a runner starts.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/194  
**Merged:** no. `pr-checks.yml` was dispatched four times (`49908138581`, `49908341524`, `49908762896`, `49909442749`). Each job failed in a few seconds with no runner and no steps. The same thing started happening to other workflows around 21:15 UTC, including the queue supervisor. Annotations were not readable with this token (403), so this is not a test failure.  
**Migration:** no  
**Deploy:** not run (merge did not happen)  
**Live public search:** 13 demo tutors plus "בדיקה בדיקה". Nothing else.  
**`npm run cleanup:test-users`:** deleted 0 users  
**`npx tsc --noEmit`, `npx expo lint`, `npm test`:** pass, 575 unit tests

| Flow | Test file | Result | Fix PR |
| --- | --- | --- | --- |
| Pro signup | `tests/e2e/fitness.spec.mjs` | pass | none (already green) |
| Admin approval email | `tests/e2e/notices.spec.mjs` | pass | #194 |
| Student signup | `tests/e2e/student-signup.spec.mjs` | pass | #194 |
| Phone OTP (flag on, sends mocked) | `tests/e2e/whatsapp-login.spec.mjs` | pass (4) | none |
| Search | `tests/e2e/browse.spec.mjs` | pass | none |
| Book and cancel | `tests/e2e/booking.spec.mjs` | pass | none |
| Reviews | `tests/e2e/lessons.spec.mjs` | pass | none |
| Account deletion | `tests/e2e/delete-account.spec.mjs` | pass | none |
| Report and block | `tests/e2e/report-block.spec.mjs` | pass | #194 |
| Notice emails (approval, alert, booking, family, cancel, reschedule, reminder, rejection, account deletion) | `tests/e2e/notices.spec.mjs` | pass | #194 |

Outbox rows are claimed in the test so `send-tutor-notices` does not mail anyone. Users are `test-e2e070-…@example.com`. Auto-decline was not invoked: that function would decline every stale request in the live project. The contact spec was not re-run because it sends a real message.The Playwright runs finished green. I'll check whether GitHub Actions will start the pull-request checks now.The Playwright runs all passed: 31 existing flow specs, 18 specs re-run on the latest main, and 4 phone-login specs with sends mocked.

Pull request [#194](https://github.com/k4vwm25nw7-code/mifgash/pull/194) is still open. GitHub Actions is still failing new jobs in a few seconds with no runner, including this branch's `pr-checks` run and other workflows, so it was not merged and the deploy was not started.
