Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: The new-tutor email notices (supabase/functions/send-tutor-notices: notices.ts and adminNotice.ts) don't include the pro's gender (tutors.gender, added in migration 0056 / PR #146), while they do include other profile details. Add a line "מגדר: אישה" / "מגדר: גבר" to the plain-text and HTML versions only when gender is set (omit when null). Make sure the function selects the gender column. Unit test first. Redeploy the edge function after merge. No migration. PR title: "Gender in tutor notice emails".


---
## Result (2026-12-15 17:53)
Status: success, engine: $e, turns: n/a, cost: n/a, 6 min

I'll start from the project rules and the phase 2 notes, then add gender to the new-tutor notice emails only when it's set.The new-tutor emails list name, subjects, and price, and leave gender out. I’ll add a failing unit test for the “מגדר” line, then wire it into both builders.The failing tests match the missing gender line. The HTML check for any slash would also reject the profile URL, so I’ll narrow that to slash gender forms and then add the line.New-tutor alert emails and the admin new-tutor notice now include **מגדר: אישה** or **מגדר: גבר** in the plain-text and HTML bodies when `tutors.gender` is `women` or `men`. The line is left out when gender is null or any other value, and the subject is unchanged. `send-tutor-notices` selects `gender` for both of those mails.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/157 — **merged yes** (squash). No migration, and the change does not touch RLS, auth, or permissions. There were no PR checks; local typecheck, lint, and unit tests were the gate.

**Migration applied:** no.

**Tests:** `tsc` pass, `expo lint` pass, `npm test` **493 pass / 0 fail**. No Playwright spec covers these emails. No RLS run (no migration).

**Deploy:** [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49581334464) on `09799f1` **succeeded**. `send-tutor-notices` redeployed (version 30, ACTIVE, `verify_jwt` still off).

**Live search:** 14 approved profiles — 13 demo tutors plus **בדיקה בדיקה** (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted 0 users.

**Open:** nothing.New-tutor notice emails now include **מגדר: אישה** or **מגדר: גבר** when the pro’s gender is set, and leave that line out when it is not.

Pull request https://github.com/k4vwm25nw7-code/mifgash/pull/157 is squash-merged. There was no migration. Typecheck, lint, and unit tests passed (493). The Cloudflare Pages deploy on `09799f1` succeeded, and `send-tutor-notices` is live (version 30). Public search still shows the 13 demo tutors plus **בדיקה בדיקה**.
