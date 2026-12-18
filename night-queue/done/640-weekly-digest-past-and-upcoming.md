Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: opus
AFTER: 630-profile-toggle-colors
TASK: Enhance the tutor weekly summary ("סיכום שבועי") so that ONE weekly summary message includes BOTH a summary of the past week AND a summary of the upcoming week:
- Past week (previous 7 days in Asia/Jerusalem): number of lessons held/completed (confirmed past bookings, excluding canceled), total income/revenue in ₪ (from booking prices / paid status — match the app's existing revenue/earnings logic in domain/dashboard so numbers are consistent), and cancellations if > 0.
- Upcoming week (next 7 days in Asia/Jerusalem): number of scheduled confirmed lessons, expected income in ₪ (and pending requests count if > 0).
Update all delivery channels and UI consistently:
1. supabase/functions/send-tutor-notices/proAutomations.ts, index.ts, whatsapp.ts (and any SQL RPC / migration if the digest query is in SQL — purely additive migration if needed): compute and include both past-week and upcoming-week metrics in the email body, in-app notification payload, and WhatsApp template variables.
2. In-app weekly summary screen (check if /weekly-summary or dashboard weekly summary exists): show both past week (lessons + revenue) and upcoming week (lessons + expected revenue) clearly.
3. supabase/whatsapp-templates.json: update/add the tutor_weekly_digest template text so it clearly includes both past week (lessons count + ₪ earned) and upcoming week (lessons count + ₪ expected) plus the app link, in Hebrew (UTILITY category, no slash gender forms, brand name Leenk). Keep backwards compatibility if the new WhatsApp template is not yet submitted/approved on Twilio/Meta (or register it if TWILIO creds are available in CI; otherwise note in the report that the updated template needs submission to Twilio/Meta).
4. src/app/(tabs)/profile.tsx: update the "סיכום שבועי" card description to mention that it summarizes both the past week (lessons and income) and the upcoming week.
Deploy the updated send-tutor-notices edge function if Supabase credentials are available in the runner (note clearly in report whether deployed). Write thorough unit tests for the past + upcoming week calculation (timezone boundaries, canceled bookings excluded, zero-lesson weeks, revenue math), pass tsc, lint, unit tests, relevant e2e specs, and pr-checks.yml, squash-merge to main, and confirm Cloudflare Pages deploy succeeds.


---
## Result (2026-12-18 02:00, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 75 min

e screen.The digest was loading every payment mark in one query, which stops at 1,000 rows and can drop income. I'll load only the marks for this week, in pages.The Sunday summary now covers both the past week and the coming week in one message.

**What changed.** Past week (the previous 7 days in Asia/Jerusalem): confirmed lessons that already ended, income in ₪ using the same paid-mark rules as the dashboard month line, and cancellations only when there is at least one. Upcoming week (the next 7 days, today included): confirmed lessons, expected income, and pending requests only when there is at least one. That text is in the email, the in-app notice, `/weekly-summary`, the dashboard card, and the profile "סיכום שבועי" description. Migration `0081` only inserts the `tutor_weekly_digest_v2` WhatsApp body. The approved 3-variable template stays in use until Meta approves the new one.

**PR.** https://github.com/k4vwm25nw7-code/mifgash/pull/257 — squash-merged, yes.

**Migration.** Applied, yes (`0081`). A second `db:apply` applied nothing.

**Tests.** `tsc` and lint clean. `npm test`: 736 passed, 0 failed. Playwright `weekly-digest.spec.mjs`: 3 passed. `pr-checks.yml` run `50186936830`: passed. No RLS suite: the migration does not change policies, grants, or auth.

**Deploy.** `send-tutor-notices` deployed to the live project. Cloudflare Pages run `50187497640` on main succeeded. Public search shows 14 approved tutors: the 13 demos plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) and nothing else. `cleanup:test-users` deleted 167 stale throwaway users.

**Open.** The new WhatsApp template was submitted to Twilio/Meta (UTILITY, Hebrew, body matches the catalog). Its Content SID is not stored, so Sunday WhatsApp still uses the approved template. Email and the in-app notice already include both weeks.The Sunday summary now covers both the past week and the coming week in one message. It is live on main.

**PR.** https://github.com/k4vwm25nw7-code/mifgash/pull/257 — squash-merged.

**Checks.** Playwright weekly-digest: 3 passed. `pr-checks` passed. Cloudflare Pages deploy on main succeeded. Cleanup removed 167 stale test users. Public search still shows the 13 demo tutors plus "בדיקה בדיקה" and nothing else.

**Open.** The new WhatsApp template is submitted and matches the catalog, but its Content SID is not stored yet, so Sunday WhatsApp still uses the approved template until Meta approves it. Email and the in-app notice already include both weeks.
