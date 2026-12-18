Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet
AFTER: 990-move-regulars-and-share-to-profile
TASK: Request from Gilad on the tutor dashboard (src/app/(tabs)/dashboard.tsx).

Keep the "הסיכום השבועי" link card on the dashboard, but move it to the bottom of the page, after the calendar. The monthly panel (MonthStats, the month with lesson counts, income and payments) should be the upper part of the dashboard.

After brief 990, "הקבועים שלי" and "הקישור לפרופיל שלי" are no longer on the dashboard.

Order:
1. Keep status banners and pending requests ("ממתינות לאישור") at the top, and the availability setup card if it is shown.
2. Then the monthly panel (MonthStats).
3. Then the rest of the dashboard as it is now: reminders, tomorrow drafts, and the calendar.
4. The "הסיכום השבועי" card goes last, at the bottom, below the calendar.

Do not change what the weekly summary card opens or what the monthly panel shows.

Finish with a PR, merge if pr-checks pass, and confirm the Cloudflare Pages deploy.


---
## Result (2026-12-18 19:06, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 12 min

I'll start from the tutor dashboard and the phase 2 notes, then move the weekly summary card below the calendar without changing what it opens or what the monthly panel shows.The dashboard already puts the month panel above the calendar. I'll rebase onto latest main, then move the weekly summary card to the bottom.The weekly summary card now sits at the bottom of the tutor dashboard, under the calendar. The month panel is the first block after status banners, pending requests, and the availability setup card. It still opens `/weekly-summary`, and the month panel is unchanged.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/299  
**Merged:** yes (squash). No migration, and nothing touches existing RLS, auth, or permissions.  
**Migration applied:** no.  
**Tests:** `tsc` and `expo lint` passed. Unit tests: 755 passed, 0 failed. Playwright (Chrome, `--workers=1`, `E2E_PORT=8081`): 3 passed, 0 failed (month-panel order, weekly summary still opens, dashboard retry still shows the card). `pr-checks` on the branch passed.  
**Deploy:** "Deploy to Cloudflare Pages" on main succeeded (run 50345233638).  
**Live search:** 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) and nothing else. `cleanup:test-users` deleted 0 users.  
**Open:** nothing.The weekly summary card is at the bottom of the tutor dashboard, under the calendar, and the month panel stays above it.

https://github.com/k4vwm25nw7-code/mifgash/pull/299 is squash-merged. The Cloudflare Pages deploy on main succeeded. Live search still shows the 13 demo tutors plus "בדיקה בדיקה" and nothing else.
