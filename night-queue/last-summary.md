# Night queue 2026-12-16 19:03 (Asia/Jerusalem)

## 000-prestoren-bug-scan-claude (28 min, success, claude)
Status: success, engine: $e, turns: 118, cost: $7.606759600000005, 28 min

e first name) and left out family and children, favorites, alerts, the pro's student lists and emails. Fixed in #175; please proofread the Hebrew once.
- **P1-1 Live smoke failing:**
  - The script was stale; the data is correct. Live shows 13 demo tutors plus 502eec57, which is what the rule expects. Fixed in #173, and the smoke now passes.
  - The failure-report step is broken too: `createIssue` should be `issues.create` in `.github/workflows/live-smoke.yml`. **You need to change that line.**
- **P1-2 No admin email when a rejected pro resubmits:** the admin notice fires on insert only. Fix is in PR #180.

**PRs:**
- **Merged and deployed** (each passed `pr-checks.yml` first; both deploys succeeded; I confirmed the new pages on the live site):
  - #173: live smoke script
  - #174: "עד 1 שעות" wording on my lessons
  - #175: privacy policy
  - #176: deletion page for signed-out visitors
  - #177: a malformed `?id=` now shows "not found" instead of a retry that can never work
  - #178: admin no longer says "update failed" when only the list reload failed
  - #179: Android/iOS back goes to the previous step in the become-pro wizard instead of losing the draft. Not tested on a device yet; please try it on the first dev build.
- **Left open: #180** (migration 0064, not applied to live). It adds a trigger on `tutors` that resets an existing email outbox row, so it isn't purely additive. Its rollback-only check against live fails without the migration and passes with it. To ship: merge, then `npm run db:apply`.

**Tests:**
- Typecheck passes; lint has 0 errors and 1 harmless warning.
- `npm test`: 553 passed, 0 failed.
- Full Playwright suite against live: 96 passed, 0 failed. It ran on main before #179 was merged.
- `cleanup:test-users` left nothing behind.
- `test:rls` was not run, since no policy changes were merged.

**Live checks (read-only):** all email outboxes are sent with none stuck, all 5 scheduled jobs are healthy, and email sending is switched on. New registrations do send you the admin email.

**Store blockers still open:**
1. Reviewer account (P0-1).
2. Report and block for user content (P0-2).
3. Not code, still to set up: push keys for iOS and Android, `mifgash://**` on the sign-in redirect allow-list, the `eas.json` submit config, store screenshots and the Play feature graphic, and a test on a real device.

The report also lists the open P2/P3 items, mainly approving a pro who has no weekly hours and fitness pros seeing "מורה/תלמידים" wording.
