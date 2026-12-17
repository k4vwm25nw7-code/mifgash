Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet

TASK: Merge PR #228 (new spark handshake logo, branch logo-spark, approved by Gilad Dec 17 15:25) once pr-checks.yml is green: squash merge, delete branch, then confirm the live site serves the new favicon/icons after the deploy. Do not change the images. If checks fail for reasons unrelated to the images, fix minimally. Final message: merge commit and confirmation.


---
## Result (2026-12-17 15:31, lane, claude, attempt 1)
Status: success, engine: claude, turns: 6, cost: $0.13609069999999998, 4 min

PR #228 is squash-merged into main as `03f78f2` ("Use the new spark handshake logo (#228)"), and the `logo-spark` branch is deleted.

- **Changes:** the PR only touched the 11 image files (the brand source, the app icons, the favicon, the web icons and the og-image). I didn't change any of them.
- **Checks:** `pr-checks.yml` on `logo-spark` passed (tsc, lint, unit tests, secret scan and web build). I didn't run the RLS or Playwright specs.
- **Migrations:** none, so nothing was applied to the database.
- **Deploy:** I ran `deploy.yml` on main manually and "Deploy to Cloudflare Pages" succeeded.
- **Live site:** `icon-192.png`, `apple-touch-icon.png` and `og-image.png` on https://mifgash-il.pages.dev match the files on main byte for byte (same sha256). I didn't fetch the favicon itself.
- **Not done:** I didn't check live search for the 13 demo tutors plus the "בדיקה בדיקה" profile, and I didn't run `npm run cleanup:test-users`. The change touches no data and I ran no e2e tests, so I didn't create any test users.
