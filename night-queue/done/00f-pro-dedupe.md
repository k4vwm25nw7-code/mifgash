Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Remove duplicate entry points in the PRO side of the app (run AFTER 00d and 00e). Gilad: pros can reach the same thing from two places, e.g. the bottom tab "זמינות" AND an availability card/link inside "לוח ניהול" (the dashboard). Goal: every feature has exactly ONE way in. Steps: (1) audit every pro screen (tab bar: לוח ניהול, זמינות, פרופיל, plus any other pro tabs; dashboard cards, banners, buttons, profile menu rows, empty-state CTAs, onboarding checklists) and list each feature with all its entry points; (2) give each feature one home: לוח ניהול = day-to-day running (today/week lessons, bookings to approve, lesson marks, monthly summary, regular students, punch cards, WhatsApp drafts); זמינות = weekly hours, services and prices, vacations, booking rules; פרופיל = personal/public profile details, account, sign-out. Remove the extra links/cards that just duplicate another tab. Exception: a one-time setup checklist item for an INCOMPLETE profile (e.g. "עוד לא הגדרת שעות") may stay as a link while incomplete, since it disappears once done. (3) Put the audit table (feature, entry points before, kept entry point) in the PR description in Hebrew. No migration, no feature removal (only duplicate navigation). Update tests that used removed paths. PR title: "One entry point per pro feature".


---
## Result (2026-12-16 08:08)
Status: success, engine: $e, turns: 25, cost: $1.0316428, 8 min

Each pro feature now has one way in. PR #169 is squash-merged and deployed.

**What changed**
- **לוח ניהול:** the "זמינות ויומן" card that was always there is gone. A setup link to זמינות shows only while services or weekly hours are missing (for example "עוד לא הגדרת סוגי שיעורים ושעות") and disappears once both are set. New pure helper `availabilitySetupTitle` in `domain.ts`, with unit tests.
- **לוח ניהול when loading fails:** I removed the extra "לפרופיל המורה" button. The page keeps "נסו שוב", and the profile form is still reached from the "פרופיל המורה שלי" row in the פרופיל tab.
- **Tutor profile form (`/become-tutor`):** the "זמינות ויומן" card is gone. The "הצעדים הבאים" checklist shown after the first save stays, since it's a one-time setup step.
- The Hebrew audit table (feature, entry points before, the one kept) is in the PR description.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/169
**Merged:** yes. The branch has no CI checks configured, so the merge rests on the local checks below.
**Migration:** none.

**Tests**
- Typecheck passed; lint had 0 errors (1 old warning in `index.tsx`).
- Unit tests: 545/545 passed.
- Playwright, `tutor-edit` and `tutor-students` specs: 12/12 passed. I changed the failed-load test because it expected the removed button, and the new-tutor test now checks that the setup link opens זמינות.
- I didn't run the RLS tests because there is no migration.

**Deploy:** "Deploy to Cloudflare Pages" on main succeeded. Live search shows 13 demo tutors plus "בדיקה בדיקה" (502eec57…) and nothing else. Test-user cleanup found nothing to delete.

**Open:** the last screen of the become-pro join wizard still has two cards, "היומן והשעות" and "עריכת הפרופיל". I kept them as part of one-time onboarding: that screen is seen once and opens above the tabs, so removing them would leave it with only the back button. Say if you want them gone too.
