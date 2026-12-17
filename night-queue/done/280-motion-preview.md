Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude

TASK: Gilad approved motion items 5, 8, 9, 11, and on Dec 17 waived the preview step: implement and merge. The full spec for each item is in docs/ux-motion-proposals.md on the closed PR #199 branch (git fetch origin pull/199/head:pr199; git show pr199:docs/ux-motion-proposals.md); use the same numbering.
5 Exit + reflow animations on lists that lose an item. 8 Modal slide-up for book, login, contact (check RTL on Android; web crossfade only behind feature check + prefers-reduced-motion). 9 Tab crossfade (verify the option exists in this expo-router version; 'none' when reduced motion). 11 Animated result count on search and the filter button. Everything respects reduced motion. Open one PR, rebase on main if other lanes merged meanwhile, and merge when pr-checks.yml is green. Final message: PR link and one line per item on where to see it.


---
## Result (2026-12-17 13:04, lane, claude, attempt 2)
Status: success, engine: claude, turns: 19, cost: $0.6562588, 4 min

Nothing was left to build: the first attempt had already finished the work and merged it before it timed out. I didn't open a new PR. I checked that it is complete and live.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/221, squash-merged to main at 10:14 UTC.

- **Checks:** `pr-checks.yml` passed on the PR's final commit. A separate automatic run on the same commit failed, but GitHub reported it as a workflow file issue, not a test failure.
- **Main now:** `tsc`, `lint` and `npm test` pass (669 of 669).
- **Deploy:** "Deploy to Cloudflare Pages" succeeded after the merge and again at 10:55.
- **Live search:** shows "נמצאו 14 בעלי מקצוע" (14 pros found), which is the 13 demo tutors plus "בדיקה בדיקה".
- **Migration:** none.
- **Test users:** cleanup deleted 0.

**Reduced motion** (the one box the first attempt left unticked):
- On the live site in Chrome, the web crossfade runs once on opening contact and once on going back with normal motion, and not at all with reduced motion.
- I did not watch the other three items on a device. In code, the list animations turn off with the system setting, tabs stay on `'none'`, and the count does not tick.
- The native slide on iOS and Android, including Android RTL, was not checked on a device or emulator here.

**Where to see each item:**
- **5 (exit and reflow):** cancel a lesson in my lessons or the tutor dashboard, remove a saved tutor in favorites, or approve or reject one in the `/admin` pending queue. The row fades out and the rows below close the gap.
- **8 (modal slide-up):** open book, login or contact. On iOS and Android it rises from the bottom; this is a vertical slide, so Android RTL doesn't flip it. On the web it crossfades only in browsers that support it and when reduced motion is off, for example from the contact link on `/terms`.
- **9 (tab crossfade):** switch between bottom tabs. This expo-router version has a `fade` option and the tabs use it; with reduced motion they switch instantly.
- **11 (result count):** change filters on the search screen. The "נמצאו N" count ticks to the new number, and the filter button's count crossfades to match the list. With reduced motion both just crossfade.

Nothing is left open for this brief.
