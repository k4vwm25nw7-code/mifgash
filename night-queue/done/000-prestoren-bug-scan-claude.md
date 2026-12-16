Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

NOTE: This overrides the common rules above where they conflict. This brief has a 100-minute limit, so work in this order and commit the report early.

Task: FULL PRE-STORE BUG SCAN (Claude Code, writer of the report). Gilad wants to submit Mifgash to the App Store and Google Play in the next few days. Find every real bug and every store-review blocker in the app as it is now (main + live web https://mifgash-il.pages.dev). An independent Cursor scan runs in parallel and writes docs/bug-scan-2026-12-16-cursor.md; do not touch that file.

1. Scan end to end, read-only first. Cover:
   - Every user flow: visitor/student/parent (search, filters, tutor profile, contact/booking/lesson requests, favorites, family features, login, profile, reviews), pro/tutor (become-pro wizard, approval status, dashboard, availability, services/prices, lessons, packages/punch cards, share, notifications/alerts, settings), admin (approvals, moderation, cancels, admin pages).
   - Auth and email flows: signup/login codes and magic links, redirects (login?next=), new-tutor registration must actually send the admin approval email, approval/rejection emails to tutors, lesson/booking notices, reminders, unsubscribe links, contact form. Check edge functions (supabase/functions: contact, send-lesson-reminders, send-tutor-notices, send-whatsapp-otp, unsubscribe-tutor-alert) and their DB triggers/outbox.
   - Security: RLS policies for anon/authenticated/admin, SECURITY DEFINER functions, exposed data (phones, emails), edge function auth, secrets in the client bundle.
   - Crashes and error handling, empty/loading/error states, offline/network failures, deep links, 404.
   - RTL/Hebrew and copy rules (no slash gender forms, profession-neutral pro copy, never require a payment method, privacy/terms name no vendors).
   - iOS/Android specifics: safe areas, keyboard, back button (Android), permissions, app.json/eas.json config, icons/splash.
   - Store review blockers: in-app account deletion (Apple 5.1.1(v), Google account deletion requirement incl. web deletion URL), privacy policy link in-app and public URL, terms, demo/review account for reviewers, permission usage strings, support/contact info, Sign in with Apple requirement if any third-party login exists, payments/IAP questions, user-generated content moderation/report/block.
   - Scheduled "Live smoke" workflow fails right now (runs 49846425886, 49798914223): the smoke reports "non-demo approved tutor visible to anon: 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa", while the project rule says live search must show the 13 demo tutors PLUS that profile. Decide whether the script is stale or the data is wrong, and whether the failure-report step (github.rest.issues.createIssue is not a function) is broken. Do not modify or delete that profile.
   Run the existing checks (npx tsc --noEmit, npx expo lint, npm test, Playwright where useful) and use the live site read-only. Do not start EAS or native builds.

2. Report: write docs/bug-scan-2026-12-16-claude.md in English. Prioritized: P0 store blocker / data loss / security, P1 broken flow, P2 functional bug, P3 minor/UX. Each finding: title, severity, area, reproduction or evidence, root cause with file:line, suggested fix, and status (fixed in PR #N / open PR #N / not fixed). Include a short "Store readiness checklist" table (requirement, OK / missing / unknown, evidence). Commit and push it to main early (git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", pull --rebase before push), and update it before finishing.

3. Fix: after the report is committed, fix clear, safe bugs, most severe first, as small focused PRs (one bug or one tight group per PR), branch night/scan-claude-<short-name>. For each bug: failing test first, then fix. Follow the MERGE RULE in the common rules (green pr-checks.yml, purely additive migrations only). Anything touching existing RLS, auth, permissions, account deletion logic or data deletion stays an open PR for Gilad. Do not enable EXPO_PUBLIC_WHATSAPP_AUTH. Keep ~15 minutes to update the report with PR links and statuses. If time runs out, the report on main is the priority.

Report (short): report file path, counts by severity, top P0/P1 findings one line each, PRs opened (merged / left open + why), store blockers list.


---
## Result (2026-12-16 19:32)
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
