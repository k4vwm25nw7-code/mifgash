Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: Follow-up to PR #235 (owner approved changing RLS for this, Dec 17). Today is_test tutor rows are hidden from the real admin only in app code. Move that rule into the database: update the relevant RLS/read policies (and any admin RPCs/views) so rows with is_test=true are not returned to admin or regular users, except to the test runner/service role and the row's own owner. Keep the demo tutors and the "בדיקה בדיקה" profile (502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa) visible exactly as today; do not delete or modify any data. New migration only (no edits to old migrations); record it in schema_migrations when applied at merge. Add a DB test proving: admin cannot read is_test rows, owner can, public search unchanged, e2e cleanup still works. Run a fresh-session self-review focused on auth/permissions regressions. Keep PR body generic (no security details; the repo is public). Pass pr-checks.yml, merge, apply the migration to live, confirm deploy.


---
## Result (2026-12-17 18:08, lane, claude, attempt 1)
Status: success, engine: claude, turns: 16, cost: $2.8404352, 51 min

atabase now hides test tutor profiles from admins, and the change is merged, applied to live and deployed.

**What changed**
- **New migration `0078_test_tutors_hidden_from_admin_rls.sql`:** admins now get the same rule as every other login. A test tutor row and its lessons are visible only to:
  - the service role, so cleanup is unaffected;
  - the tutor's own login;
  - the people booked in the lesson;
  - the test runner (localhost requests and the older throwaway test logins).

  To filter lessons for admins I added a small database helper, `tutor_hidden_from_admin`. It always returns false for non-admins, so it tells them nothing. No data was changed.
- **App filters removed:** the filters PR #235 added in `src/lib/api.ts` were taken out, because the database now does the same job. As a side effect, the admin's list of upcoming lessons no longer comes back short when test lessons were dropped after the 50-row limit.
- **New DB test (`test-db420-` prefix, cleans up after itself):** it shows that an admin on the live site cannot read a test tutor or its lessons, and that the owner, the people booked in the lesson and the test runner still can. It also checks that public search is unchanged and that cleanup still deletes a test tutor. I added the new prefix to `cleanup:test-users`.
- **Fresh-context review:** an independent review focused on permission regressions found no blocking issues.

**Results**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/236. The PR body is generic, with no security details.
- **Merged:** yes, squash-merged as a70f599. `gh pr merge` kept failing with GitHub server errors; the merge went through on the GitHub API with an explicit commit message.
- **Migration:** applied to live and recorded in schema_migrations as version 0078. A second `db:apply` applied nothing.
- **Tests:** all passed.
  - Typecheck, lint and unit tests: 682/682.
  - Full RLS suite: 243/243, including the 7 new cases.
  - Admin Playwright specs: 6/6.
  - pr-checks: green after each rebase.
- **Deploy:** "Deploy to Cloudflare Pages" succeeded on a70f599.
- **Live check:** public search shows the 13 demo tutors plus "בדיקה בדיקה" and no test rows. `cleanup:test-users` deleted 0 users.

**Still open:** admins can still read a few smaller tables that belong to a test tutor, such as payment details, reviews and content reports about it. The brief only covered tutor rows and their lessons; extending the rule to those tables would need another migration.
