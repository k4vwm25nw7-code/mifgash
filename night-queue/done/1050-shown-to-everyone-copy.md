Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet

TASK: Copy change from Gilad, on the professional profile page (src/app/become-tutor.tsx).

The green status line currently reads: "הפרופיל אושר ומוצג בחיפוש."

Change it to exactly: "הפרופיל אושר ומוצג לכולם"
No period at the end.

Only this sentence (approved: 'הפרופיל אושר ומוצג בחיפוש.'). Do not change the dashboard strings that say the profile is not shown in search.


---
## Result (2026-12-18 18:52, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 8 min

I'll change only the approved-profile status line on the professional profile page, then verify it against the rest of the copy so the dashboard search strings stay as they are.The approved status line is only on the professional profile page. I'll update that sentence and lock it with a unit test so the dashboard search copy stays unchanged.PR checks passed. I'll rebase onto the latest main, then merge only if the branch is still green.The approved-profile status line on the professional profile now reads **הפרופיל אושר ומוצג לכולם**, with no period. The dashboard lines about a profile that is not shown in search are unchanged.

PR: https://github.com/k4vwm25nw7-code/mifgash/pull/297  
Merged: yes (squash). No migration, and the change does not touch RLS, auth, or permissions.  
Migration applied: no.  
Tests: `tsc`, lint, and `npm test` passed locally (748 pass, 0 fail). `pr-checks` passed on the branch after the rebase onto latest `main`. No Playwright spec covers this sentence.  
Deploy: [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/50342447643) on `main` succeeded. The live profile bundle contains the new sentence. Public search lists 14 approved tutors: 13 demos plus בדיקה בדיקה (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`).  
`npm run cleanup:test-users` deleted 14 stale test users. Nothing left open.
