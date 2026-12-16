PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
Gilad approved the live auth config change for the reviewer test phone (only adding the sms_test_otp entry).

Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

TASK: Store reviewer demo access (Gilad approved Dec 16 2026, 19:53, including this live auth config change).
- Create a fixed reviewer test phone with a fixed OTP via the Supabase management API (auth config sms_test_otp, e.g. a +9725XXXXXXXX number not owned by anyone, with a 6-digit code), and also a reviewer email+password account if email sign-in supports passwords; otherwise document the email OTP path. Only add the test OTP entry; change nothing else in auth config.
- Seed that reviewer user as a student with a realistic profile, and a second reviewer account as an approved pro that is EXCLUDED from public search (live search must still show only the 13 demo tutors plus 502eec57-…). Mark both so cleanup:test-users never deletes them.
- Write docs/store-review-login.md with the exact reviewer instructions (Hebrew + English) for App Store Connect and Play Console "App access". Store the credentials NOT in the repo: write them to the Actions job summary is NOT allowed either; put only the phone number and say the code is in Supabase auth config. Never print the OTP or password in logs.


---
## Result (2026-12-16 22:38, lane, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 25 min

I'll start by reading the store-review and auth rules, then the cleanup and search-exclusion paths, so the reviewer accounts stay out of public search and out of test-user cleanup.Email sign-in is a one-time code, with no password field. I’ll add one test-OTP map entry for a student phone and a pro phone, seed both accounts so the pro stays out of public search, and keep the codes out of the repo and the logs.Store-review sign-in is live, and the pro account does not appear in public search.

**What changed.** Two fixed phones are in Supabase `sms_test_otp` only (the API also requires the expiry, which was empty or already past, so it is now 2027-12-31). The student login is **050-9990040** (profile נועה לוי). The pro login is **050-9990041** (יעל מזרחי, approved, with lesson types and Sunday–Thursday hours), marked `is_test` so browse hides it. Email sign-in has no password; `docs/store-review-login.md` documents the email one-time-code path. The 6-digit codes are only in the Supabase auth config.

**PR.** https://github.com/k4vwm25nw7-code/mifgash/pull/189 — **merged** (squash). No RLS, auth-policy, or permission changes.

**Migration.** No.

**Tests.** `npm test`: 575 passed, 0 failed. `pr-checks` on the branch passed (https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49898128757). No new migration, so the RLS suite was not run. No UI change, so no Playwright spec.

**Deploy.** "Deploy to Cloudflare Pages" on main succeeded (https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49898697053).

**Live search.** 14 tutors: the 13 demo profiles plus בדיקה בדיקה (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). The review pro is not in that list. `cleanup:test-users` deleted 0 users.

**Still open.** The phone screen is shown only when the store build has `EXPO_PUBLIC_WHATSAPP_AUTH=true`. That flag is still off in every deployed environment. Copy each code from the Supabase test-OTP map into App Store Connect and Play Console. Do not commit them.
