Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: Fix the WhatsApp templates that Meta rejected, and submit the two that were never submitted. Gilad approved this on Dec 18, 2026. Do not send any WhatsApp message to anyone, and do not turn WhatsApp notifications on.

Current status from Twilio (Dec 18, 2026):
Rejected at creation:
- tutor_booking_confirmed (mifgash_tutor_booking_confirmed): "נקבע שיעור {{1}} בתאריך {{2}} בשעה {{3}}." Reason: too many variables for its length.
- family_tutor_rescheduled (mifgash_family_tutor_rescheduled): "השיעור עם {{1}} {{2}} הועבר למועד חדש: {{3}} בשעה {{4}}." Reason: too many variables for its length.
- family_confirmed (mifgash_family_confirmed): "השיעור עם {{1}} {{2}} אושר. המועד הוא {{3}} בשעה {{4}}." Reason: variables can't be at the start or end of the template. Check the body and the variable order the sender fills; the rejection may come from a variable that ends up at an edge after substitution, or from how it was submitted.
- family_auto_declined (mifgash_family_auto_declined): "הבקשה לשיעור {{1}} עם {{2}} נסגרה כי לא התקבלה תשובה בזמן. המועד היה {{3}} בשעה {{4}}." Reason: variables can't be at the start or end of the template.
Never submitted (no content_sid):
- tutor_pending_nudge
- tutor_weekly_digest_v2 (the Sunday summary with both the past week and the upcoming week)

Do this:
1. Rewrite only the rejected bodies so they satisfy Meta's rules: no variable at the start or end, and enough fixed text for the number of variables. Keep the meaning, Hebrew, Leenk name, profession-neutral wording, no slash gender forms. Use new template names with a leenk_ prefix and a version suffix, because a rejected name may not be reusable.
2. Keep the variable order the sending code fills, or update the code so the variables still match the new body. Do not change who receives which notice.
3. Submit the rewritten templates and the two missing ones (tutor_pending_nudge, tutor_weekly_digest_v2) to Twilio/Meta for approval, using the existing script scripts/twilio-create-templates.ts. Twilio credentials are on this machine in ~/.config/twilio/api-key-sid and ~/.config/twilio/api-key-secret if present, or in the workflow secrets; never print them. Before submitting tutor_pending_nudge and tutor_weekly_digest_v2, check their bodies against the same Meta rules and fix them the same way if needed.
4. Record the new content SIDs in supabase/whatsapp-templates.json, and in the whatsapp_templates table only if that is how the sender picks them, without changing RLS.
5. If the GitHub Actions runner cannot reach Twilio credentials, prepare everything in the PR and say exactly what was not submitted.
6. Do not delete old templates.

Pass tsc, lint, unit tests, and pr-checks.yml, squash-merge to main if green and no migration changes existing RLS/auth/permissions, and confirm the deploy succeeds. Report each template: new name, new body, submitted yes/no, and its approval status right after submission.


---
## Result (2026-12-18 13:55, lane, claude, attempt 1)
Status: success, engine: claude, turns: 32, cost: $1.4963127999999999, 11 min

ת כאן: {{7}} אפשר לכבות את הסיכום השבועי בפרופיל. | yes | pending |

**What changed**
- **Variables:** every variable is in the same order the sender already fills it, so there was no code change to the sending path and no change to who gets which notice. For the two family notices with a person's name, the second variable now reads naturally after "שנקבע" (for example "שנקבע עבור נועה" or "שנקבע עבורך").
- **Why family_confirmed was rejected:** the body ended with `{{4}}.`, and Meta counts a variable followed only by a full stop as being at the end. The repo's template check missed this. It now catches it, and it also rejects bodies with too little fixed text for their variables (at least 2 fixed words per variable, plus 2). Both rules have unit tests.
- **Script fix:** `scripts/twilio-create-templates.ts` now stops before submitting anything if a Twilio name already exists with a different body.
- **Content SIDs:** recorded in `supabase/whatsapp-templates.json` and, through migration 0083, in the `whatsapp_templates` table. The sender reads the table first, so this was needed. The migration only updates the body and SID on existing rows; it doesn't change RLS, permissions or auth, and deletes nothing. It was applied at merge, and a second `db:apply` applied nothing.

**Two things to know**
- **A wrong digest version is also pending at Meta.** Twilio already had a content item named `leenk_tutor_weekly_digest_v2` with the old digest body, and my first run of the script submitted it for approval. That's why I fixed the script, and why the new body uses the `_v3` name. That item is not used anywhere and I did not delete it.
- **These SIDs will be used before Meta approves them.** As soon as the weekly digest v2 has a SID, the sender switches to it. So if WhatsApp notices are turned on before Meta approves these six templates, those messages will try to use pending templates. Wait for all six to be approved before turning WhatsApp on.

**Results**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/266, squash-merged.
- **Tests:** typecheck, lint and secret scan clean; unit tests 736 passed, 0 failed. `pr-checks.yml` passed on the branch before and after the rebase.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded.
- **Live search:** shows 14 tutors, the 13 demo tutors plus "בדיקה בדיקה" (502eec57…).
- **Cleanup:** `cleanup:test-users` deleted 0 users. This change created no test users.

**Still open:** Meta's decision on the six templates.
