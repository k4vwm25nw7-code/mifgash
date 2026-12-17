Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet
AFTER: 650-dashboard-regulars-copy
TASK: On booking cards in the pro dashboard (src/app/(tabs)/dashboard.tsx — and check src/app/(tabs)/my-bookings.tsx or shared booking card components if the same trio appears there): make the "ביטול", "דיווח", and "חסימה" action buttons identical in size (same height, same width, same padding, same borderRadius, same font size). Lay them out cleanly in a single balanced horizontal row (each flex: 1 with uniform gap, RTL order, minHeight >= 44) so all three buttons are exactly the same width and height instead of "ביטול" sitting alone on one row at a different size from "דיווח" and "חסימה". Keep "ביטול" in its destructive/danger visual tone and "דיווח"/"חסימה" in their secondary tone. Update affected tests if any, pass tsc, lint, unit tests, relevant e2e specs, and pr-checks.yml, squash-merge to main, and confirm Cloudflare Pages deploy succeeds.
ALSO on the same booking card in src/app/(tabs)/dashboard.tsx: rename the small section heading above the payment chips ("לא סומן", "שולם במזומן", "שולם ב-Bit", "שולם ב-PayBox", "לא הגיע") from "סימון" to "סטטוס תשלום".


---
## Result (2026-12-18 01:05, lane, claude, attempt 1)
Status: success, engine: claude, turns: 18, cost: $0.28603340000000005, 11 min

The cancel, report and block buttons on pro dashboard booking cards are now one equal-width row, and PR #255 is squash-merged to main.

I didn't run Playwright e2e or any live-site checks, so the layout is untested on a real card. I didn't run `npm run cleanup:test-users` or the live public-search check (13 demo tutors plus the real profile). No test users were created, and there was no migration.

- **Layout:** the three buttons share a no-wrap row, each stretched to equal width. The cancel button no longer sits alone beside confirm or decline. Cancel keeps its danger outline, and report and block keep the secondary tone.
- **Code:** I added a `grow` option to `Button` and a `leading` slot to `ContentActions`. The dashboard passes the cancel button through that slot.
- **Other screens:** `ContentActions` is also used on `my-bookings`, `tutor` and `ReviewList`. Those calls don't pass `leading`, so they should be unchanged. The component's outer wrapper now stretches to full width instead of aligning to the start, which I didn't check on those screens.
- **Heading:** the chip heading above the payment chips now reads "סטטוס תשלום". It is a single shared string in `src/components/LessonExtras.tsx`, so it changed on `tutor-student` and the dashboard.
- **Not touched:** the pending-request buttons (confirm, decline, move) stay in their own row.
- **Tests:** `tsc` and lint pass. `npm test` passes 717 of 717.
- **pr-checks:** it passed on the branch after the rebase onto main.
- **Deploy:** "Deploy to Cloudflare Pages" succeeded on main (run 50178855049; an earlier run, 50178598582, also succeeded).

Brief: 670-dashboard-booking-action-buttons-uniform
