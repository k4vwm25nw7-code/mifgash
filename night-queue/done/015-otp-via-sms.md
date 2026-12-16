PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.

Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
MODEL: sonnet

TASK: Gilad decided (Dec 16 2026, 20:00) that the phone sign-in code goes by SMS, not WhatsApp (Meta blocks WhatsApp authentication templates for new unverified accounts, Twilio error 60242 / Meta 2388185). Update the phone sign-in from brief 010 (merged or open PR): signInWithOtp({ phone, options: { channel: 'sms' } }); Hebrew copy says "קוד ב-SMS" / "כניסה עם מספר טלפון" instead of WhatsApp; keep email fallback and the flag (rename it only if trivial; otherwise keep EXPO_PUBLIC_WHATSAPP_AUTH). Update tests and docs/store-review-login.md accordingly. WhatsApp stays only for notifications (brief 020).


---
## Result (2026-12-16 22:11, lane, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 18 min

I'll switch phone sign-in from WhatsApp to SMS and keep the email fallback. First I'm reading the phase 2 notes and the current sign-in code from brief 010.Phone codes still go out as WhatsApp. I'll find every sign-in string and test that names that channel so the SMS switch stays complete.The flag stays `EXPO_PUBLIC_WHATSAPP_AUTH`. Phone codes will use the SMS channel, and the Hebrew sign-in copy will say SMS and phone number.Phone sign-in now sends the code by SMS. The email fallback is unchanged, and the flag stays `EXPO_PUBLIC_WHATSAPP_AUTH` (still off in every deployed environment).

**What changed.** `signInWithOtp` and adding a phone both use `channel: 'sms'`. The Hebrew copy is "כניסה עם מספר טלפון" and "קוד ב-SMS". WhatsApp remains only for contact links and later notifications. Store-review notes match the new labels.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/183  
**Merged:** yes (squash). No migration, and no RLS, auth-settings, or permission changes.  
**Migration applied:** no.

**Tests:** `tsc` passed. Lint passed with one existing warning in `index.tsx`. Unit tests 549 passed, 0 failed. Playwright SMS sign-in 4 passed (flag on) and email sign-in 1 passed (flag off). `pr-checks.yml` passed on the rebased branch.  
**Deploy:** "Deploy to Cloudflare Pages" on main succeeded (run 49893041416).  
**Live search:** 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) and nothing else. `cleanup:test-users` deleted 0 users.

**Open:** the flag is still off, so the live site keeps email sign-in until a build turns it on. The store review number is still not configured.
