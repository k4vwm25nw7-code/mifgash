Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

TASK: WhatsApp OTP sign-in in the app, behind the existing EXPO_PUBLIC_WHATSAPP_AUTH flag (keep it OFF in all deployed envs).
Backend is already live: Supabase phone provider = Twilio Verify (WhatsApp channel). Client call: supabase.auth.signInWithOtp({ phone: '+972…', options: { channel: 'whatsapp' } }) then verifyOtp({ phone, token, type: 'sms' }). Email sign-in stays as fallback.
- Remove the obsolete Meta path: supabase/functions/send-whatsapp-otp and any client code using it (PR #129 approach is dropped). Close PR #129 if still open with a one-line note.
- UI: "כניסה עם ווטסאפ" option on the sign-in screen, Israeli phone input (normalize 05X… to +9725X…), code entry screen, resend with cooldown, clear Hebrew errors (invalid number, wrong/expired code, rate limit). Fallback link "לא קיבלת? כניסה במייל".
- No duplicate accounts: a user who signed up with email and then signs in by phone (or vice versa) must be able to link both to one account. Implement "add phone" / "add email" in the profile using supabase.auth.updateUser + OTP verification. Don't auto-merge existing accounts.
- Pros no longer must have an email (notifications will move to WhatsApp in a later brief), but keep the email field optional in profile.
- Store review: document in docs/store-review-login.md how to give Apple/Google reviewers a test phone with a fixed OTP (Supabase "test OTP" setting). Do NOT change live auth config; leave it as a step for Gilad's approval.
- Tests: unit tests for phone normalization and the flow logic; Playwright spec with the flag on, mocking the OTP endpoints. Never send real OTPs in tests.
This touches auth: open the PR but follow the merge rule (if the diff changes existing auth/RLS/permissions behavior beyond the flag-gated new UI, leave it open and explain).


---
## Result (2026-12-16 20:58)
Status: success, engine: $e, turns: 71, cost: $2.8031764000000012, 82 min

or an invalid number, a wrong or expired code, a rate limit, and a phone or email that already belongs to another account.
- **Linking accounts (flag on):** the profile has "הוספת מספר ווטסאפ" for accounts without a confirmed phone and "הוספת מייל" for accounts without an email. Both are verified by code, so either sign-in method reaches the same account. A phone or email that already belongs to another account is refused, never merged. Phone-only accounts show their number in the profile.
- **Pro email:** it was already optional (phone or email is enough). An account with no email works on the server side too, so no migration was needed.
- **Removed:** the Meta `send-whatsapp-otp` function, its unit test, and the old `PLAN.md`. PR #129 was already merged, so there was nothing to close.
- **Store review:** `docs/store-review-login.md` explains how to set up a test phone with a fixed code. Nothing was changed in the live auth settings; it's a step for Gilad to approve.

**Results**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/181
- **Merged:** yes (squash). There is no migration and no RLS or permission change. With the flag off, the email sign-in calls are the same; only some error messages are now more specific.
- **Migration applied:** none needed.
- **Tests:**
  - **Typecheck, lint, unit:** tsc passes; lint has 0 errors and 1 warning that was already there; unit tests 548/548.
  - **RLS:** 219/219.
  - **Full Playwright, flag off:** 96 passed, 4 skipped. The 4 skipped are the new WhatsApp cases, which only run on a flag-on build.
  - **New WhatsApp spec, flag-on build:** 4/4 passed. All code-sending and checking calls are mocked, so no real codes were sent.
  - **Other checks:** expo-doctor 20/20; the iOS and Android prebuild and exports, the web export, the secret scan and its self-test, and the PR checks run all passed.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded. Live search shows 14 tutors: the 13 demo tutors plus "בדיקה בדיקה" (502eec57…), and nothing else. `cleanup:test-users` deleted 129 test users.

**Still open**
- The old `send-whatsapp-otp` function is gone from the repo, but if it is still deployed on Supabase, or the Send SMS hook still points at it, someone needs to delete or turn it off in the dashboard. I did not change anything live.
- Setting up the reviewer test phone is waiting for Gilad's approval.
- A pro who signs in by phone only gets no email notices until the planned move to WhatsApp notifications.
