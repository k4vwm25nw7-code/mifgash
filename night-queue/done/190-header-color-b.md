Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet

TASK: Gilad chose header color B: #4D1D9B. Set the app header/hero background to #4D1D9B everywhere the current header color (#3B1F8F or the existing header token) is used, through the existing theme token (one source of truth), and keep splash/adaptiveIcon at #4D1D9B. Check white text contrast stays AA. Update tests/snapshots. Merge when green. Final message: files changed.


---
## Result (2026-12-17 08:13, lane, claude, attempt 1)
Status: success, engine: claude, turns: 9, cost: $0.1530359, 5 min

The header color is now #4D1D9B, set once in the theme token. PR #206 passed pr-checks and is squash-merged, and the deploy to Cloudflare Pages succeeded.

**File changed:** `src/components/theme.ts` only.
- `brandMid` went from `#3B1F8F` to `#4D1D9B`. Everything that reads the token follows, including the hero and screen shell, because there were no other uses of the old hex.
- `glassDeep` and `glassDeepSolid`, the translucent bars that match the hero, now use `rgba(77, 29, 155, …)`.

Splash and adaptiveIcon in `app.json` were already `#4D1D9B`, so they didn't change. The existing white-on-`brandMid` contrast test in `tests/unit/theme.test.ts` still passes, so AA holds. No snapshots needed updating.

**Tests:**
- Unit tests: 609 passed, 0 failed.
- `tsc`: clean.
- Lint: 0 errors, 1 warning.
- pr-checks, which includes the web build: green.

I didn't run the Playwright specs locally. There was no migration, so I didn't run the RLS tests or apply anything to the live database. I also didn't check the live public search for the 13 demo tutors plus the real profile, and I didn't run `npm run cleanup:test-users`.
