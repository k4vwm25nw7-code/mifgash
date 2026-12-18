Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet
TASK: Request from Gilad: cancel the in-app notices about lesson approval or rejection. In general he does not want notices inside the app.

The "הודעות" block (src/components/InAppNotices.tsx) is now shown on the profile tab (src/app/(tabs)/profile.tsx). It shows stored rows from in_app_notices, including "הבקשה לשיעור לא אושרה".

1. Remove the in-app notices block from the app entirely, including from the profile. Remove InAppNotices and its API helpers if they become unused.
2. Do not drop the in_app_notices table and do not delete stored rows. Do not change RLS.
3. Do not change WhatsApp or email delivery.
4. Leave short success or error banners that confirm an action the person just did, such as "השיעור בוטל". Those are not the notices block.
5. If brief 900 adds a decline reason to an in-app notice, the student must still see the reason on the declined lesson in "השיעורים שלי". Do not depend on the notices block for that.
6. Update tests that expect the "הודעות" block.

Finish with a PR, merge if pr-checks pass, and confirm the Cloudflare Pages deploy.


---
## Result (2026-12-18 18:20, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 7 min

I'll remove the in-app notices block from the app while leaving the database, WhatsApp, and email delivery unchanged. First I'm reading the brief and locating every place the notices UI is used.The notices block looks already removed on main. I'll check that commit and whether decline reasons still show on the student's lessons without the notices UI.The in-app notices block is already gone from the app, and the change is on main.

**What changed.** `InAppNotices` is no longer rendered on the profile (or anywhere else), and the component plus `listInAppNotices` / `markInAppNoticeRead` are removed. The `in_app_notices` table, its rows, and its RLS are unchanged. WhatsApp and email delivery still run, including inserts into that table when there is no WhatsApp send and no deliverable email. Action banners such as "השיעור בוטל" stay. A declined lesson still shows its status and cancel reason on "השיעורים שלי" through `BookingCard`. No test asserted the "הודעות" block.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/292  
**Merged:** yes (squash, `481c530`). Independent `pr-checks.yml` on `lane/998-remove-in-app-notices-pr` passed.  
**Migration:** no.  
**Tests:** `tsc` and `expo lint` passed; `npm test` 742 passed, 0 failed. No migration, so no RLS run for this change.  
**Deploy:** "Deploy to Cloudflare Pages" on main succeeded (run [50335861269](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/50335861269), head `481c530`).  
**Live search:** 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) and nothing else. `npm run cleanup:test-users` deleted 51 stale test users.  
**Open:** nothing for this brief.Live public search shows the 13 demo tutors plus "בדיקה בדיקה" and no one else. Cleanup removed 51 stale test users.
