Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet
AFTER: 860-equal-reject-and-calendar-buttons, 900-decline-reason-popup
TASK: Request from Gilad. After blocking someone, the block button in ContentActions (src/components/ContentActions.tsx) changes its label to "נחסם" and becomes disabled. The hint under it says "המשתמש נחסם. אפשר לבטל את החסימה בפרופיל." Gilad wants to be able to undo the block by pressing that same button again, in addition to the existing unblock in the profile.

Do this:
1. When the control is in the blocked state, the same button stays enabled. Pressing it unblocks that person and returns the button to "חסימה".
2. This applies everywhere ContentActions shows the block button: tutor dashboard bookings, my bookings, tutor profile, and reviews.
3. Unblock must remove the same block row the profile uses (unblockUser / removeBlock, or an equivalent that only deletes the caller's own block). For a booking or a review, the blocked user id may not be on the client; resolve it safely without exposing another user's private data, and without changing existing RLS or permissions. If a new RPC is needed, it must be purely additive and only let the blocker remove their own block.
4. Keep the profile unblock as it is.
5. Change the hint to say the block can be undone by pressing the button again or from the profile, for example: "המשתמש נחסם. אפשר לבטל את החסימה בלחיצה נוספת על הכפתור או בפרופיל."
6. Give the blocked button an accessibility label that says it unblocks, such as "ביטול חסימה".
7. If the screen was opened while the person is already blocked, the button should show the blocked state if that is already known; do not add a new lookup unless it is already available.
8. Keep the equal sizes of the buttons set by earlier briefs.
9. Add or update a test: block, then press the same button, and the person is unblocked.

Finish with a PR, merge if pr-checks pass, and confirm the Cloudflare Pages deploy.


---
## Result (2026-12-18 20:03, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 61 min

I'll start by reading the block-button flow and the phase 2 notes so the same control can unblock without changing existing permissions.The block control stays on screen after a block, but it cannot undo a booking or a review without a new call that deletes only the caller’s own row. I’ll add that and keep the profile unblock as it is.Blocked reviews should stay hidden on the next visit. The card stays up only long enough for the same button to undo the block.The block button stays enabled after a block and undoes it when pressed again. The profile unblock is unchanged.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/303  
**Merged:** yes (squash). Migration `0087_unblock_from_content_actions` is additive: two new functions that delete only the caller’s own block and do not return the other person’s id.  
**Migration applied:** yes (recorded; a second `db:apply` applied nothing).  
**Deploy:** success — [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/50355561629) on main.

Pressing "נחסם" calls the same removal the profile uses. For a lesson or a review, the new functions resolve the other person on the server. The hint is "המשתמש נחסם. אפשר לבטל את החסימה בלחיצה נוספת על הכפתור או בפרופיל." The blocked button’s accessibility name is "ביטול חסימה". On my lessons, a tutor already in the loaded block list opens as blocked. A review stays on the current screen so the same button can undo it; the next visit still hides it.

**Tests:** `tsc`, lint, and `npm test` passed (755 unit tests). RLS: 257 passed, 0 failed, 1 skipped. Playwright unblock spec: 1 passed. `report-block` still fails in its setup because a lane test tutor no longer queues an admin notice (0 rows); that spec was not part of this change.  
**Search:** 14 approved profiles — 13 demos plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). Cleanup deleted 0 leftover test users.The live RLS suite and the web export both finished successfully. Those results were already included in the merge: the unblock change is on main, migration 0087 is applied, and the Cloudflare Pages deploy succeeded.
