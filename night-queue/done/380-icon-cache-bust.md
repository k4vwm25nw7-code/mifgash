Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet
TASK: Safari still shows the old logo when bookmarking (browser icon cache; live files are already the new logo). Bust the cache: in src/app/+html.tsx bump the apple-touch-icon query to ?v=3, and make every other icon reference carry ?v=3 too (favicon link, manifest.webmanifest icon srcs, the manifest link itself, og:image). Nothing else. Merge per the merge rule and confirm the live HTML has ?v=3.


---
## Result (2026-12-17 16:11, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 14 min

I'll bust the icon cache by adding `?v=3` to every icon reference, then ship it through checks, merge, and a live HTML check. First I'm reading the current icon links and the branch state.The bookmark icon is still requested as `apple-touch-icon.png?v=2`, and the other icon URLs have no version. I’ll add `?v=3` on each of those references.Web icon URLs now use `?v=3`, so Safari and other browsers fetch the new logo instead of the cached one.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/230  
**Merged:** yes (squash). No migration, and nothing touched existing RLS, auth, or permissions.  
**Migration applied:** no  
**Deploy:** “Deploy to Cloudflare Pages” on main succeeded (run 50071890488).

Live HTML at https://mifgash-il.pages.dev includes `apple-touch-icon.png?v=3`, `favicon.ico?v=3` (the explicit link and the one Expo appends), `manifest.webmanifest?v=3`, and `og-image.png?v=3`. The live manifest icon srcs are `icon-192.png?v=3` and `icon-512.png?v=3`.

**Tests:** `tsc`, lint, and `npm test` passed (676 pass, 0 fail). `pr-checks.yml` passed on the branch after rebase onto latest main (run 50071435469). No Playwright spec covers these head links. No RLS tests (no migration).

Public search shows 14 approved profiles: the 13 demo tutors plus `בדיקה בדיקה` (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `npm run cleanup:test-users` deleted 15 stale test users. Nothing left open.
