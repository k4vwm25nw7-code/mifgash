Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet

TASK: Small UI alignment from Gilad, on the profile Google Calendar card (src/app/(tabs)/profile.tsx, GoogleCalendarSection).

The success sentence "היומן חובר. כל שיעור שתאשר יתווסף אליו." starts a bit too far left. Its right edge is not under the right edge of the title "יומן גוגל".

Cause: that Text uses styles.alertError, which sets paddingHorizontal: space.md (around line 745). In RTL that inset moves the sentence left of the title. The title has no such inset.

Fix: remove the horizontal inset from this connected banner only, so the sentence lines up with the title "יומן גוגל" on the right. Do not change alertError for other error messages unless they have the same mismatch and are the same banner. Do not change the copy. Do not add explanations.

Done when the right edge of "היומן חובר..." lines up with the right edge of "יומן גוגל".


---
## Result (2026-12-18 18:50, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 12 min

I'll align the connected-calendar sentence with the "יומן גוגל" title by removing only that banner's horizontal inset. First I'll read the profile section and how `alertError` is used.The connected line uses `alertError`, which adds horizontal padding the title does not have. I'll drop that inset on this banner only and check how the calendar card is tested.The calendar card no longer includes that old sentence, so the spec never reaches the alignment check. I'll assert the connect button that is on the card, then measure the banner.The success line now lines up. The error and unconfigured lines on that same banner still use the inset, so I’ll clear it there too and check their edges.The Google Calendar return line on the profile now lines up with the title "יומן גוגל".

The banner was using the shared alert style, which adds horizontal padding. In Hebrew that inset pushed the sentence left of the title. That banner now uses the existing flush style, so the padding is gone. Other error messages still use the shared style. The copy is unchanged.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/296  
**Merged:** yes (squash)  
**Migration:** no  
**Tests:** `tsc` pass, lint pass, unit tests 742 pass / 0 fail, Playwright `google-calendar` 2 pass / 0 fail, `pr-checks` pass  
**Deploy:** success — [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/50342033819) on main  
**Public search:** 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`), nothing else  
**Cleanup:** deleted 28 stale test users  
**Open:** nothingThe calendar banner alignment is on main. The connected line now shares the right edge of "יומן גוגל".

Pull request https://github.com/k4vwm25nw7-code/mifgash/pull/296 was squash-merged. The Cloudflare Pages deploy succeeded, and public search still shows the 13 demo tutors plus "בדיקה בדיקה".
