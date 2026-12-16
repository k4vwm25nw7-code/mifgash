Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Rename the "מלמדים? הצטרפות כמורה" entry (profile screen row for signed-out/regular users, and any other place with the same join-as-tutor wording: search empty states, footer, web landing, wizard title, emails) to an inclusive wording that covers trainers, music teachers and private tutors, with no slash gender forms: row title "מלמדים או מאמנים?" and action/subtitle "הצטרפות כבעלי מקצוע". Where only one short label fits (button), use "הצטרפות כבעלי מקצוע". Keep the icon unless it is tutor-only (graduation cap): switch it to a neutral icon from the existing icon set (e.g. briefcase/sparkle), no new dependency. Update tests. No migration. PR title: "Inclusive join-as-pro wording".


---
## Result (2026-12-16 08:16)
Status: success, engine: $e, turns: 19, cost: $0.6137418000000001, 8 min

I renamed the tutor-only join wording, merged it, and the deploy to Cloudflare Pages succeeded.

**What changed**
- **Profile row:** the title is now "מלמדים או מאמנים?" with the subtitle "הצטרפות כבעלי מקצוע". The graduation-cap icon is replaced by `add-circle-outline`. The icon set in the app has no briefcase or sparkle, so I picked the most neutral icon already in it rather than changing the font.
- **Buttons on the dashboard and availability empty screens:** "הצטרפות כבעלי מקצוע".
- **Join form (`/become-tutor`):** the title is "הצטרפות כבעלי מקצוע", the subtitle is "מלמדים או מאמנים? ההצטרפות לוקחת כמה דקות", and the sign-in prompt is "כדי להצטרף כבעלי מקצוע יש להתחבר.".
- The search empty states, footer, landing page and emails didn't use the old wording, so they're unchanged.
- I updated the three affected e2e specs (tabs, booking, tutor-edit).

**Results**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/170
- **Merged:** yes, squash. The repo runs no CI on pull requests, so my local runs were the only checks.
- **Migration:** none.
- **Tests:** typecheck is clean. Lint has 0 errors and 1 warning, which was already there in `(tabs)/index.tsx`. Unit tests pass 545/545 and the Playwright specs pass 16/16.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded.
- **Live search:** 14 approved tutors: the 13 demo tutors plus "בדיקה בדיקה" (502eec57…), and nothing else.
- **Test-user cleanup:** ran it; it deleted 0 users.

**Still open:** the two empty-screen titles still say "עדיין אין לך פרופיל מורה.", and the existing tutor's join-form title is still "פרופיל המורה שלי". Both fall outside the join wording, so I left them alone.
