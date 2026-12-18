Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
AFTER: 1070-e2e-promised-flows
TASK: Prepare PR #300 (branch lane/1060-move-public-url-to-comen), which points public links at https://comen-il.pages.dev. Gilad approved preparing it on Dec 18, 2026.

Do:
1. Rebase or merge latest origin/main into that branch. It is behind main. Resolve conflicts without dropping today's profile, signup, or calendar changes.
2. Confirm both hosts already deploy the app: the deploy workflow publishes to comen-il and to mifgash-il.
3. Check whether the live edge functions accept requests from https://comen-il.pages.dev (CORS on contact, google-calendar-auth, google-calendar-sync, unsubscribe-tutor-alert) and whether the Supabase auth redirect allow-list includes that origin. If they do not, deploy the updated functions only if that deploy is already part of this PR's intended change and does not remove the old origin. Keep both origins allowed.
4. Do NOT turn on the redirect from mifgash-il to comen-il. Google branding verification is scheduled for Dec 19, 2026 at 18:48 Israel time, and the old host must keep serving the app until then. Leave deploy/mifgash-il-redirect unwired.
5. Merge PR #300 only if pr-checks.yml passes, comen-il serves the app, mifgash-il still serves the app (no redirect), and requests from comen-il are accepted by the functions the app calls from the browser. If any of those is not true, leave the PR open and say exactly what is missing.
6. Do not change Google Cloud settings. If the Calendar JavaScript origin still needs https://comen-il.pages.dev, list that as a manual step for Gilad.


---
## Result (2026-12-18 22:24, lane, claude, attempt 1)
Status: success, engine: claude, turns: 28, cost: $0.8492203999999998, 7 min

-il still serves the full app with no redirect.

- **Branch update:** I merged the latest origin/main into `lane/1060-move-public-url-to-comen`. There were no conflicts, so nothing from today's profile, signup or calendar work was dropped. The only extra change is one e2e test file (`tests/e2e/in-app-notices.spec.mjs`): its sample notice text now uses the comen-il link.
- **Both hosts:** `deploy.yml` on main already publishes the app to both `comen-il` and `mifgash-il`. After the post-merge deploy, both return 200 with the app. Their link previews already point at comen-il.
- **Redirect:** not turned on. `deploy/mifgash-il-redirect/` is in the repo but not wired into `deploy.yml`, so mifgash-il keeps serving the app through the Google branding check on Dec 19 at 18:48.
- **Edge functions:** before this, the four browser-facing functions refused requests from comen-il (403); only mifgash-il was accepted. Deploying them was part of this PR, so I deployed them from the branch with the existing `deploy-public-origin-functions.yml` workflow; that run included `send-tutor-notices`. Now contact, google-calendar-auth, google-calendar-sync and unsubscribe-tutor-alert all accept both comen-il and mifgash-il and refuse any other origin. Unsubscribe links now send people to comen-il.
- **Auth redirect allow-list:** it already included comen-il and still keeps mifgash-il and `mifgash://`, so I changed nothing. The main site address in the auth settings is still the old host.
- **Checks:** typecheck and lint are clean, and all 768 unit tests passed. `pr-checks.yml` passed twice: after the merge from main, and again after a second update that only touched queue files. I didn't run the Playwright tests locally.
- **Deploy:** "Deploy to Cloudflare Pages" on main (run 50380921780) succeeded.
- **Live search:** shows the 13 demo tutors plus בדיקה בדיקה (502eec57-…) and nothing else.
- **Cleanup:** `cleanup:test-users` deleted 0 users.
- **Migration:** none.

PR: https://github.com/k4vwm25nw7-code/mifgash/pull/300

**Manual steps for Gilad:**
1. In the Google Cloud OAuth client, add `https://comen-il.pages.dev` to the Authorized JavaScript origins, next to `https://mifgash-il.pages.dev`. I didn't change any Google Cloud settings.
2. After connecting Google Calendar, tutors now come back to comen-il. A tutor who starts on mifgash-il therefore lands on the other host and may have to sign in again there.

The redirect stays off until someone wires it in after the branding check.
