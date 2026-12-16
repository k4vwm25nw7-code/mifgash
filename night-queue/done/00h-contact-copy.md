Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Contact screen ("יצירת קשר"): remove the explanatory paragraph at the top of the form card ("אפשר לכתוב לנו שאלה, לדווח על בעיה או לספר לנו על מורה. לא צריך להירשם..."). Leave nothing in its place: the card starts directly with "נושא הפנייה". Keep the hero title/subtitle and the rest of the form unchanged. Also fix the RTL punctuation in the message placeholder, which renders as "?במה אפשר לעזור" (question mark on the wrong side); it must read "במה אפשר לעזור?" correctly in RTL. Trivial copy change, no migration. PR title: "Simplify contact form".


---
## Result (2026-12-16 08:23)
Status: success, engine: $e, turns: 29, cost: $0.7302806000000001, 6 min

I simplified the contact form, merged it and deployed it to the live site.

**What changed**
- **Intro removed:** the paragraph at the top of the "יצירת קשר" card is gone, and the card now starts directly with "נושא הפנייה". The title, subtitle and the rest of the form are unchanged.
- **Question mark fixed:** the placeholder now reads "במה אפשר לעזור?" with the question mark at the end. The library that renders the app on the web lets the browser pick each text field's direction, and an empty field defaulted to left-to-right. I set only the message field to right-to-left. I checked the result in Chrome and WebKit.
- **Test added:** the contact test now checks that the paragraph is gone and that the message field is right-to-left.

**Results**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/171
- **Merged:** yes (squash). The repo has no CI checks for this branch, so the merge rests on the local checks below.
- **Migration:** none.
- **Tests:**
  - Typecheck passes.
  - Lint shows 0 errors and 1 warning that was already on main.
  - Unit tests: 545/545 pass.
  - Contact Playwright spec: 1/1 pass in Chrome. The Playwright setup only runs Chrome, so WebKit was a one-off manual check.
  - Web, iOS and Android exports build, and the secret checks pass.
  - I didn't run the RLS/DB tests because there's no migration.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded. On the live site the paragraph is gone and the field is right-to-left.
- **Live search:** 14 approved tutors, the 13 demo tutors plus "בדיקה בדיקה" (502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa) and nothing else.
- **Cleanup:** `cleanup:test-users` found 0 users to delete.

Nothing is left open.
