Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: Finish the rename to "Comen" in the places that are still live with the old name. Owner decision: the brand is written exactly "Comen".
1. Deploy the already-updated calendar functions google-calendar-auth and google-calendar-sync, so new calendar events say "שיעור ב-Comen" instead of "שיעור ב-Leenk". Do not change their behavior.
2. Supabase Auth email templates and sender name: the repo files supabase/templates/*.html already say Comen, but the live Auth sender name and the confirmation, invite and magic-link subjects/bodies still say Leenk. If the Management API can update only the email sender name and those email templates, apply the repo wording and set the sender name to Comen. Do not change auth providers, OTP, SMTP credentials, RLS, or permissions. If this cannot be done safely, leave it and say exactly what is still Leenk.
3. Do not change WhatsApp/Twilio/Meta templates, and do not turn WhatsApp sending on. Do not change internal identifiers, URLs, logo images or the intro video.
4. Report what is live as Comen and what still says Leenk.


---
## Result (2026-12-18 16:39, lane, claude, attempt 1)
Status: success, engine: claude, turns: 14, cost: $0.5494410000000001, 1 min

Calendar functions and Auth emails now say Comen live. I made no repo changes, so there's no PR, nothing to merge and no migration. No code changed, so I didn't run the test suites or a Cloudflare deploy.

**1. Calendar functions: done.**
- I deployed `google-calendar-auth` and `google-calendar-sync` from the repo. Each went from version 1 to version 2 and is active.
- Behaviour is unchanged. The only difference from the old live code was the brand text: new calendar events now say "שיעור ב-Comen", and the redirect page title is "Comen".
- The JWT settings are unchanged: off for auth, on for sync. A quick check shows auth answers 302 and sync answers 401 without a login, as before.

**2. Auth email sender and templates: done.** I updated only the sender name and these three emails through the Management API:
- **Sender name:** Comen.
- **Subjects:** "קוד האישור שלך ל־Comen" (confirmation), "הוזמנתם ל־Comen" (invite), "קוד הכניסה שלך ל־Comen" (magic link).
- **Bodies:** the repo's `supabase/templates/{confirmation,invite,magic_link}.html`. These matched the live versions except for Leenk→Comen.
- I compared the whole Auth config before and after: exactly those 7 settings changed. Providers, OTP, SMTP credentials, RLS and permissions were not touched.

**What is live as Comen:**
- the website at https://mifgash-il.pages.dev
- the Auth sender name and the confirmation, invite and magic-link emails
- the two calendar functions
- `send-tutor-notices` and `contact`, which were redeployed after the rename

**What still says Leenk (left alone, as the brief asked):**
- **WhatsApp templates:** `supabase/whatsapp-templates.json`, migrations 0076, 0081 and 0083, and the unit tests that check those template bodies (`tests/unit/whatsappNotice.test.ts`, `tests/unit/weeklySummary.test.ts`). The templates registered with Twilio/Meta were not changed, and WhatsApp sending is still off.
- Internal identifiers, URLs, logo images and the intro video were not changed.
- **Not covered by the brief:** the other Auth emails (recovery, email change, reauthentication and the notification emails) still have the default English subjects. They don't say Leenk.
