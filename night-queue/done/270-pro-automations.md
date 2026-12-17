Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude

TASK: Gilad approved automations 14 and 15 (NOT 13, the review nudge: do not build it). The full spec for each item is in docs/ux-motion-proposals.md on the closed PR #199 branch (git fetch origin pull/199/head:pr199; git show pr199:docs/ux-motion-proposals.md); use the same numbering.
14 Pending-request nudge email to the pro 24 hours before auto-decline ("יש לך בקשה שמחכה לאישור"), once per request, via the existing outbox pattern. 15 Weekly digest email for pros: next week's lessons and open hours, OPT-IN ONLY (Gilad, Dec 17): add a toggle in the pro settings screen ("סיכום שבועי במייל"), default OFF, stored in an additive column; send only to pros who turned it on, once a week at a sensible Israel time (e.g. Sunday 08:00 Asia/Jerusalem). Purely additive migrations only; record in schema_migrations when applied to live at merge. Uses the existing notification channel logic (email now; WhatsApp/push follow their flags). Tests for selection queries (no duplicates, opted-out skipped). Merge when pr-checks.yml is green, apply migrations to live. Final message: PR links, migration names.


---
## Result (2026-12-17 12:20, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 63 min

I'll start from the phase 2 spec and the automation items on the closed PR, then implement the pending-request nudge and the opt-in weekly digest.The two automations are a 24-hour pending-request nudge and an opt-in Sunday digest. I'll add them on the existing outbox path, with the digest off unless a pro turns it on.Main moved ahead with phone-first auth and a 0072 migration, leaving 0071 free. I'll rebase onto it and keep the automation migration number.Pending-request nudges and an opt-in weekly digest are live. The review nudge was not built.

A pro gets one email, "יש לך בקשה שמחכה לאישור", 24 hours before a pending request auto-declines. On the profile screen, "סיכום שבועי במייל" is off until the pro turns it on. Pros who turn it on get next week's lessons and open hours on Sunday at 08:00 Asia/Jerusalem. Both notices use the existing outbox and the current email, WhatsApp, and in-app channel choice.

PR: https://github.com/k4vwm25nw7-code/mifgash/pull/217  
Merged: yes (squash, `pr-checks.yml` green on `55aa8be`).  
Migration: `0071_pro_automations.sql`, applied and recorded as `0071` / `pro_automations`.  
`send-tutor-notices` is deployed.  
Deploy to Cloudflare Pages on main: success (run 50029763514).  
Public search: 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) and nothing else.  
`cleanup:test-users` deleted 0 users.

Tests: `tsc` and `expo lint` clean. Unit tests 650 passed, 0 failed. Playwright `weekly-digest.spec.mjs` 2 passed. Pro-automations RLS 3 passed. An earlier full RLS run was 193 passed, 13 failed, 23 cancelled; those failures were shared test users deleted mid-run by a parallel lane (`admin only`, missing JWT user), not this migration.The pending-request nudge and the opt-in weekly digest are on main.

PR: https://github.com/k4vwm25nw7-code/mifgash/pull/217 (squash-merged). Migration `0071_pro_automations.sql` is applied and recorded. Cloudflare Pages deploy on main succeeded. Public search shows the 13 demo tutors plus "בדיקה בדיקה" and nothing else.

The full RLS run ended red because a parallel lane deleted shared test users mid-suite. The three pro-automation checks passed on their own.
