Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
AFTER: 720-trim-redundant-helper-copy
TASK: Bug. When a pro opens "הפרופיל המקצועי שלי" and taps the back chevron at the top of that screen, the app goes to the home search page instead of back to the screen they came from.

Known cause to verify first: `src/app/become-tutor.tsx` renders `<ScreenShell title="הפרופיל המקצועי שלי" ...>` without a `back` prop, and `ScreenShell` defaults `back` to `backToBrowse`, which calls `router.dismissTo('/')` (`src/components/ScreenShell.tsx`). Reproduce it and state the root cause with file:line before changing code. Write a failing test first.

Fix: the back chevron on "הפרופיל המקצועי שלי" returns to the previous screen the pro came from (for example the profile tab or the dashboard). Use the existing `backTo` helper (previous screen when `router.canGoBack()`, otherwise a sensible fallback such as the profile tab or `/dashboard` for a pro) or an equivalent small fix. If the screen was opened directly with no history, do not send a pro to the search home if a better fallback exists.
Check other screens a pro reaches from the profile menu for the same default-back bug, and fix only those that have it. Do not change the student-facing back behavior that intentionally returns to search.
Do not change copy except what the back behavior requires. Update tests, pass tsc, lint, unit tests, relevant e2e specs, and pr-checks.yml, squash-merge to main, and confirm the Cloudflare Pages deploy succeeds.


---
## Result (2026-12-18 12:43, lane, claude, attempt 1)
Status: success, engine: claude, turns: 42, cost: $1.3874436000000006, 16 min

ter.dismissTo('/')`, so the chevron always went to the search home.

**What changed:**
- **Pro profile:** the screen now uses `backTo('/profile')`. It goes to the previous screen when there is one. If the screen was opened directly with no history, it goes to the profile tab instead of search.
- **Other profile-menu screens:** `/admin` (for a pro who is also an admin) and `/delete-account` had the same bug. They now use a new `menuBack(role)`: a pro goes back the same way, while students and admin-role logins keep the existing back to search.
- The search page and "השיעורים שלי" in the menu are tabs, so they were not affected.
- The rule itself is a small function, `menuBackFallback` in `src/lib/nav.ts`. The only visible change is that on these screens a pro's back button is now labelled "חזרה" instead of "חזרה לחיפוש בעלי מקצוע".

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/264. **Merged:** yes. **Migration:** none.

**Tests:**
- **Unit:** I wrote `tests/unit/proBack.test.ts` first and it failed before the fix. `npm test`: 751 passed, 0 failed.
- **End-to-end:** I added a case to `tutor-edit.spec.mjs`. It checks the profile tab → pro profile → back → `/profile` path, and opening the pro profile directly → back → `/profile`. I ran the tutor-edit, tabs and delete-account specs: 15 passed, 1 failed.
- **The one failure:** "profile delete-account flow removes the auth user" also fails on main without my change. The lookup for the field labelled "אישור" also matches a WhatsApp consent button labelled "אישור עדכונים".
- **Other checks:** tsc, lint, the web, iOS and Android builds, expo-doctor, the secret scan and pr-checks.yml all pass. pr-checks.yml passed after the final rebase.
- **Not run:** `test:rls` and the prebuild check, because there were no database or native changes.

**Deploy and live checks:**
- The Cloudflare Pages deploy run on main succeeded.
- Live search lists 14 profiles, which is 13 demo pros plus "בדיקה בדיקה". I counted them and confirmed that profile is among them, but did not check the other 13 are the demo ones.
- `cleanup:test-users` found nothing to delete.
- This lane's test logins use the prefix `e2e730`.

**Open:**
- That delete-account end-to-end test needs its own fix, since it fails on main too.
- One process slip: another lane added a bookkeeping commit to main after my last rebase and before the merge. GitHub merged cleanly, and I re-ran tsc, lint and the unit tests on the merged main before deploying; all passed.
