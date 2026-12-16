Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Rename the pro tab/screen label "לוח אישי" to "לוח ניהול" everywhere it appears for pros (tab bar, screen title, links, emails/notifications copy, tests). Trivial copy change, no migration. PR title: "Rename pro dashboard to לוח ניהול".


---
## Result (2026-12-16 07:59)
Status: success, engine: $e, turns: 19, cost: $0.4942596, 5 min

I renamed the pro tab and dashboard screen from "לוח אישי" to "לוח ניהול" and merged the change. The site is redeployed, but the email wording isn't live yet, because the email function wasn't redeployed.

**What changed**
- **Tab bar and screen title:** both now say "לוח ניהול". The signed-out sign-in prompt said "לוח המורה"; it now says "לוח הניהול".
- **Tutor emails:** the button and link line said "לוח הבקרה", a different name for the same screen. I changed them to "לוח הניהול" so the emails match the tab. The brief didn't mention "לוח הבקרה", so I made this call myself.
- **Other copy:** updated the unit and Playwright tests, the screenshot script, and `store/listing.md`. I also added a unit test that checks the new email link text.

**Result**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/168
- **Merged:** yes, squash. The repo runs no checks on PRs, so I merged on my local test results.
- **Migration:** none.
- **Tests:**
  - Typecheck passed.
  - Lint has 0 errors and 1 warning, which was already there in `src/app/(tabs)/index.tsx`, a file this change doesn't touch.
  - Unit tests: 544 of 544 passed.
  - Tab-bar Playwright tests (`tests/e2e/tabs.spec.mjs`): 4 of 4 passed.
  - I didn't run the full Playwright suite or the RLS tests.
- **Deploy:** "Deploy to Cloudflare Pages" succeeded on main, and the live `/dashboard` page shows "לוח ניהול".
- **Live search:** 14 approved tutors, which is the 13 demo tutors plus "בדיקה בדיקה" (502eec57…), and nothing else.
- **Test users:** `cleanup:test-users` deleted 0.

**Still open:** until `send-tutor-notices` is redeployed (`supabase functions deploy send-tutor-notices`), tutor emails will keep saying "לוח הבקרה". This is the same follow-up left after PR #157, and it's listed in the PR's test plan.
