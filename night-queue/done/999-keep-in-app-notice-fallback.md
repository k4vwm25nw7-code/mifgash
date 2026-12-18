Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet
AFTER: 998-remove-in-app-notices
TASK: Correction from Gilad about in-app notices.

He wants all notifications managed through WhatsApp or email. He then chose: keep an in-app message only as the fallback, when there is no WhatsApp send and no email.

Rows in in_app_notices are stored only in that fallback case (send-tutor-notices stores them when WhatsApp was not sent and there is no deliverable email).

Brief 998 removes the "הודעות" block entirely. After it finishes:
1. If the block was removed, restore it on the signed-in profile tab only, at the top of the profile content. Do not put it back on other screens.
2. If 998 did not remove it, leave it on the profile only.
3. Do not show it on the join flow or other forms.
4. Do not drop the table or delete stored rows. Do not change WhatsApp or email delivery.
5. Keep the "הבנתי" dismiss behavior.

Finish with a PR, merge if pr-checks pass, and confirm the Cloudflare Pages deploy.


---
## Result (2026-12-18 19:13, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 12 min

I'll restore the in-app notice block as a profile-only fallback, after checking what brief 998 changed and how notices are stored today.Brief 998 removed the notices UI. I'll recover that component and put it back only on the signed-in profile.The notices block was removed from the profile. I'll put it back there only, with the same dismiss behavior, and leave delivery and the table alone.Unit checks passed. Next I’ll build the web app and run the profile notice test in the browser.The in-app notice fallback is back on the signed-in profile only, and it is live on main.

**What changed.** Unread rows in `in_app_notices` (stored only when WhatsApp was not sent and there is no deliverable email) show again as "הודעות" at the top of the signed-in profile. "הבנתי" marks a notice read. The signed-out profile, the join wizard, and other screens do not show the block. The table, stored rows, RLS, and WhatsApp/email delivery are unchanged.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/301  
**Merged:** yes (squash `6761151`). `pr-checks.yml` on the branch passed ([run 50345806324](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/50345806324)). No migration, so nothing about RLS, auth, or permissions blocked the merge.  
**Migration applied:** no.  
**Tests:** `tsc` and `expo lint` passed. `npm test`: 755 passed, 0 failed. Playwright `in-app-notices.spec.mjs`: 2 passed, 0 failed (notice on the profile, absent from the join wizard and my lessons, dismiss writes `read_at`). No RLS run.  
**Deploy:** "Deploy to Cloudflare Pages" on main succeeded ([run 50346224643](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/50346224643), head `41ccbcc`, which includes the merge).  
**Live search:** 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) and nothing else. `npm run cleanup:test-users` deleted 0 users.  
**Open:** nothing.The web export, the in-app notices browser check (2 passed), and the branch checks all finished successfully. The profile-only fallback is merged in https://github.com/k4vwm25nw7-code/mifgash/pull/301, and the Cloudflare Pages deploy on main succeeded.
