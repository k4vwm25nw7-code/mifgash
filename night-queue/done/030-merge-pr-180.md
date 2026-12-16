Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

TASK: Gilad explicitly approved (Dec 16 2026, 19:53) merging PR #180 (admin email when a rejected pro resubmits) even though its migration adds a trigger that resets an existing email-queue row. Rebase on latest main, re-run checks, fix conflicts if any, squash-merge when green, then apply the migration to live with db:apply and record it in schema_migrations. Verify on live that resubmitting a rejected test pro queues exactly one admin email, then clean up test users.


---
## Result (2026-12-16 22:08, lane, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 10 min

I'll start from the phase 2 notes and PR #180, then rebase onto latest main and run the independent checks before any merge.PR #180 is 17 commits behind main and still uses migration `0064`, which is free. I'll rebase it, then review the migration before checks.The migration matches the existing rejection-email re-arm pattern. I'll check later tutor columns so the live check still inserts cleanly, then rebase.PR #180 is merged and live. A rejected pro who edits their profile is sent back to review, and that re-arms the single existing admin email row.

**What changed.** Migration `0064_admin_notice_on_resubmit` adds an after-update trigger. When status moves from `rejected` to `pending` (including the existing profile-edit path), it resets that tutor’s one `admin_tutor_notice_emails` row so `send-tutor-notices` sends it again. Demo and test tutors are skipped. Reject and unlist do not re-arm the row.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/180  
**Merged:** yes (squash, `85cf124` on main), after a rebase onto latest main and a green `pr-checks` run (`49891495122`).  
**Migration applied:** yes. `db:apply` recorded `0064` / `admin_notice_on_resubmit`. A second run applied nothing.

**Tests**
- PR checks: tsc, lint, unit tests, secrets, web build — all passed.
- Unit tests locally: 548 passed, 0 failed.
- Rollback check of the migration SQL on live: HTTP 201.
- After apply: a rejected test pro’s profile edit left exactly one re-armed admin notice (a second edit stayed at one row). The transaction was rolled back, so nothing was left behind and no mail was sent.
- `npm run cleanup:test-users`: deleted 0 users.

**Deploy:** “Deploy to Cloudflare Pages” on main succeeded (`49892481684`).  
**Public search:** 14 approved tutors — 13 demos plus “בדיקה בדיקה” (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). That profile was not modified.

**Open:** nothing.
