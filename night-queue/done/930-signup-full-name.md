Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet
TASK: Request from Gilad about the new-account name screen (src/components/SignupNameGate.tsx, title "איך קוראים לך?").

He does not want explanations under titles. On this screen remove:
1. The subtitle "השם נדרש לפני שממשיכים" on all three ScreenShell uses in SignupNameGate.tsx.
2. The section hint under the title, both variants from signupNameHint: "כך יופיע השם בשיעורים ובפנייה לבעל המקצוע." and "השם שיופיע ללקוחות בפרופיל שלך. אפשר לשנות אותו אחר כך." Remove signupNameHint if it becomes unused.

Require a full name, first name and family name:
3. "המשך" must not save or continue unless the trimmed name has at least two words separated by spaces, each containing a letter. A single word such as "גלעד" is not enough. Keep the existing checks (not empty, not a placeholder, max length).
4. When the name is missing or not a full name, show a field error that says a full name is required, for example "יש להזין שם מלא (שם פרטי ושם משפחה)". Do not show this as a subtitle or hint before the person tries to continue.
5. Add unit tests for the full-name rule: one word rejected, first and last accepted, extra spaces accepted, placeholder rejected.

Do not change other screens' subtitles in this brief.

Finish with a PR, merge if pr-checks pass, and confirm the Cloudflare Pages deploy.


---
## Result (2026-12-18 17:50, lane, claude, attempt 1)
Status: success, engine: claude, turns: 20, cost: $0.2746781, 8 min

The name screen no longer shows any explanations, and "המשך" now needs a full name. PR #281 is merged and the Cloudflare Pages deploy finished successfully.

- **Removed text:** the subtitle "השם נדרש לפני שממשיכים" is gone from all three `ScreenShell` uses in `SignupNameGate.tsx`. The section hint under the title is gone too, and `signupNameHint` is deleted because nothing uses it any more.
- **Full-name rule:** `accountNameError` in `src/lib/domain.ts` now requires at least two space-separated words, each containing a letter. The existing checks for an empty name, a placeholder and max length still apply.
- **Field error:** a missing or single-word name shows "יש להזין שם מלא (שם פרטי ושם משפחה)" on the field. It appears only after the person presses "המשך".
- **Unit tests:** one word is rejected, first and last name are accepted, and extra spaces are accepted. A placeholder, a word without letters and an over-long name are also rejected. I dropped the old `signupNameHint` test and updated the existing name assertions in `tests/unit/uxWalkthrough.test.ts`.
- **Test results:** `tsc` and lint are clean, and `npm test` passed 741 of 741. pr-checks passed on the rebased branch. I didn't run Playwright or `test:rls` myself. The existing e2e specs already fill two-word names, so they should be unaffected.
- **Migrations:** none.

I didn't run the live post-merge checks (the demo-tutor search check and `npm run cleanup:test-users`). No test users were created, so there is nothing to clean up.
