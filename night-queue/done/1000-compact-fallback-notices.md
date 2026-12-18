Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet
AFTER: 999-keep-in-app-notice-fallback
TASK: Request from Gilad: make the in-app fallback notices more purposeful and take less physical space on the screen.

These notices appear only on the profile, and only when WhatsApp was not sent and there is no email. Today each one is a large card: section title "הודעות", the email subject, then the full email body, including "שלום,", the explanation, the link "לצפייה בשיעורים", the signature "Comen", and a "הבנתי" button on its own line.

Make each notice a compact row:
1. Remove the section heading "הודעות".
2. Show one short line with the point of the notice, for example "הבקשה לשיעור לא אושרה" or "השיעור אושר", plus the lesson name, day and time when those are in the stored text.
3. Do not show the greeting, the signature, the bookings link, or repeated sentences.
4. Put dismiss on the same row, as a small "הבנתי" or a close control, not a separate line under the text.
5. Keep dismiss marking the notice read.
6. If several unread fallback notices exist, stack compact rows with a small gap.
7. Do not change WhatsApp or email content.

Add a unit test for turning a stored email-style body into the short line.

Finish with a PR, merge if pr-checks pass, and confirm the Cloudflare Pages deploy.


---
## Result (2026-12-18 19:30, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 15 min

I'll start by reading the proposal and the current in-app notice UI so the compact rows match the existing fallback behavior.The notices are full email cards on the profile. I'll turn each stored message into one short line and keep dismiss on that same row.Unread fallback notices on the profile are now one compact row each. The row shows the point of the notice plus the lesson name, day, and time when those are in the stored text. "הבנתי" sits on that same row and still marks the notice read. Several unread notices stack with a small gap. WhatsApp and email content are unchanged.

PR: https://github.com/k4vwm25nw7-code/mifgash/pull/304  
Merged: yes (squash). No migration.  
Tests: unit 763 passed, 0 failed. Playwright `in-app-notices` 2 passed. `pr-checks` on the branch passed.  
Deploy: "Deploy to Cloudflare Pages" on main succeeded (run 50349652119).  
Public search: 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted 0 users. Nothing open.
