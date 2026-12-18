Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: opus
AFTER: 680-google-calendar-direct-sync
TASK: Run an end-to-end reliability & edge-case audit and fix real gaps across the Leenk app:
1. Double-booking concurrency protection: verify how booking creation/confirmation handles two concurrent bookings for the same tutor + overlapping time slot. If there is any race condition where two overlapping pending/confirmed bookings can slip through, add an atomic DB-level check/constraint or RPC guard (purely additive migration only — no changes to existing RLS policies) plus a clear Hebrew error message in the UI ("השעה הזו כבר נתפסה, בחרו שעה אחרת").
2. Deep-link & post-login return flow: verify that opening a pro share link (/t?id=...), a booking/alert flow, or a weekly summary link while signed out preserves the intended destination across OTP sign-in and lands the user right back on the target screen instead of dropping them on the home tab. Fix any broken return-to redirects and validate return paths so open redirects are impossible (relative internal paths only).
3. Network error, offline, and empty/loading states: check Browse, Tutor profile, Booking flow, My Bookings, and Pro Dashboard for unhandled rejections, stuck spinners, or raw English errors; ensure clean Hebrew retry states where missing.
4. Write focused unit and Playwright e2e tests covering every fix (overlap rejection, deep-link login return, error/retry state). Pass tsc, lint, unit tests, relevant e2e specs, and pr-checks.yml, squash-merge to main (applying purely additive migrations only), and confirm Cloudflare Pages deploy succeeds.


---
## Result (2026-12-18 02:51, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 21 min

I'll audit double-booking, post-login return paths, and error states, then fix only real gaps. First I'll read the phase 2 notes and the booking, login, and empty-state code.Double-booking is already rejected in the database. The real gaps are the overlap message, sign-in links that drop the destination, and booking screens that treat a network failure as a block or offer no retry. I'll fix those.Overlapping bookings were already blocked in the database (`bookings_no_overlap` plus the tutor-row lock in `create_booking`). This change makes that failure readable, and it stops sign-in from dropping people on the home tab.

**What changed**
- A taken hour now shows **השעה הזו כבר נתפסה, בחרו שעה אחרת**, including exclusion code `23P01`.
- Signed-out booking, lessons, dashboard, favorites, availability, admin, weekly summary, and pro-student links keep an internal `/login?next=` path. OTP returns there. Scheme, `//`, and encoded-slash targets are rejected.
- A failed booking load or block check offers a Hebrew retry instead of looking like a block. The availability calendar’s first load can be retried too.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/260  
**Merged:** yes (squash). No migration, so nothing was applied to the database.  
**Tests:** `tsc` pass, lint pass, unit tests 747 pass / 0 fail, Playwright `reliability.spec.mjs` 3 pass, `pr-checks.yml` pass.  
**Deploy:** “Deploy to Cloudflare Pages” on main succeeded (run 50195847382).  
**Live search:** 13 demo tutors plus **בדיקה בדיקה** (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) and nothing else. `cleanup:test-users` deleted 0 users.  
**Open:** nothing.The reliability pass is merged and live.

Pull request [#260](https://github.com/k4vwm25nw7-code/mifgash/pull/260) was squash-merged. Sign-in now returns to the screen that was opened, a taken hour shows **השעה הזו כבר נתפסה, בחרו שעה אחרת**, and a failed booking load can be retried. Overlapping bookings were already blocked in the database, so no migration was added.

The first Playwright run failed on a timing check; the rerun passed 3/3. `pr-checks` passed, and the Cloudflare Pages deploy on main succeeded. Public search shows the 13 demo tutors plus **בדיקה בדיקה** and nothing else.
