Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude

TASK: Follow-up to lane 290. Gilad (Dec 17) confirmed all existing real accounts are his own test accounts and explicitly approved deleting them so that every user has a phone; phone sign-in is mandatory. 1) Remove the legacy email sign-in link/flow added in 290 ("יש לי חשבון ישן עם מייל") and any email-only auth path; email stays only as an optional profile field. 2) Add a server-side guarantee that every new auth user has a verified phone (e.g. a check in the signup/profile-creation path; additive only, do not change existing RLS policies). 3) One-time cleanup on live: delete auth users that have no phone, EXCEPT: the 13 demo tutors (keep their profiles visible in search exactly as now; if they have auth users, keep them), the protected profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa ("בדיקה בדיקה", never modify or delete), and the store-review test phones in sms_test_otp. First do a dry-run listing counts (no personal data in logs or PR, the repo is public), then delete with their dependent rows handled by existing cascades. Do it as a script run at merge, not a migration that rewrites data later. Tests for the new guarantee. Merge when pr-checks.yml is green. Final message: PR link, how many users were deleted (count only), confirmation that search still shows the 13 demo tutors plus "בדיקה בדיקה".


---
## Result (2026-12-17 12:58, lane, claude, attempt 1)
Status: success, engine: claude, turns: 6, cost: $3.0519282000000003, 48 min

he brief allowed merging even though this adds a check on auth and deletes data.

**What changed**
- **Login screen:** the "יש לי חשבון ישן עם מייל" link and the email sign-in code are gone. The screen asks only for a phone and an SMS code. Email can still be added from the profile as an optional contact.
- **Server-side guarantee:** migration `0073_auth_users_require_phone.sql` adds a new function and a check that runs before any new login is saved. It refuses a login without a phone, so no profile is created and no email is sent. No existing policy, grant or trigger was changed. Addresses at the reserved `example.com` domain are allowed so test and demo logins keep working; nobody can receive mail there, so they can't be used to sign in.
- **One-time cleanup:** `scripts/delete-phoneless-users.mjs` has a `--dry-run` mode and a `--yes` mode and prints counts only. It keeps the demo tutors, the protected profile, the store-review logins and their `sms_test_otp` phones, and other lanes' test logins.
- **`make-admin.mjs`** now also accepts a phone.

**Cleanup on live**
- Dry run: 3 logins had no verified phone (1 admin, 2 student).
- After deleting them, a second dry run found 0.
- Search before and after: 13 demo tutors plus בדיקה בדיקה, nothing else. The protected tutor row is identical before and after.
- `cleanup:test-users` deleted 0.

**Tests:** all passed.

| Check | Result |
|---|---|
| Unit tests | 661 pass, 0 fail |
| Full RLS suite on live, after the migration | 233 pass, 0 fail |
| Playwright login specs | 5 pass, 0 fail |
| tsc, lint, web/iOS/Android exports, expo-doctor, secret checks | all clean |

The new tests check that an email-only login is refused, that a phone login gets its profile and family, and that test logins still work.

**Migration:** applied and recorded as 0073; a second `db:apply` applied nothing. The SQL was also run on live inside a rolled-back transaction before merge.

**Deploy:** "Deploy to Cloudflare Pages" on main succeeded. The live bundle has the phone sign-in and no longer contains the old-account link.

**Open, for Gilad:**
- **No admin login now.** The deleted admin was his. After he signs in once by SMS, run `node scripts/make-admin.mjs <his phone>`.
- **The protected profile can't sign in.** Its login (502eec57…) has only an email and no phone. It was kept untouched as required, but with email sign-in gone nobody can sign into it from the app until a phone is added to that login. That needs his number and his OK.
