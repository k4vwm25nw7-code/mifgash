Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet
TASK: On the phone login screen (card currently showing heading "כניסה עם מספר טלפון" and below it a separate small input label "נייד" above the 050-1234567 TextInput): merge the word "נייד" into the heading above in the same font/style so the heading reads "כניסה עם מספר טלפון נייד", and remove the separate "נייד" label above the phone input field (keep a clear accessibilityLabel on the TextInput). Check if the same login card appears on any other route/component (e.g. auth/login screen or modal) and keep it consistent. Update affected tests, pass tsc, lint, unit tests, relevant e2e specs, and pr-checks.yml, squash-merge to main, and confirm Cloudflare Pages deploy succeeds.


---
## Result (2026-12-18 00:38, lane, claude, attempt 1)
Status: success, engine: claude, turns: 17, cost: $0.2304585, 8 min

The phone login heading now reads "כניסה עם מספר טלפון נייד", and the separate "נייד" label above the input is gone.

- **What changed:** `LoginForm` has the new heading, and `Field` has a new `hideLabel` option. The phone input still has `accessibilityLabel="נייד"`. The same `LoginForm` is used by `/login` and the profile tab's signed-out state, so both match. I updated the heading assertion in `whatsapp-login.spec.mjs`.
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/248
- **Merged:** yes, squash-merged after the `pr-checks.yml` run on the rebased branch passed.
- **Migration:** none, so nothing applied.
- **Tests:**
  - `tsc` and lint passed.
  - Unit tests: 704 passed, 0 failed.
  - E2E `whatsapp-login` and `tabs` specs: 9 of 9 passed.
- **Deploy:** I ran `deploy.yml` on main and it finished green.
- **Cleanup:** `npm run cleanup:test-users` deleted 0 users.
- **Not done:** I didn't check the live public search for the 13 demo tutors plus the real approved profile.
- **Not run:** the RLS tests, since no database or policy code changed.
