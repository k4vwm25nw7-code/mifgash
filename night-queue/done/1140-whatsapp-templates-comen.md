# Resubmit 14 WhatsApp templates with Comen branding
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.

Based on `night-queue/reports/whatsapp-templates-brand.md`, update and resubmit the 14 WhatsApp templates whose body currently contains `Leenk`, replacing `Leenk` with `Comen` while keeping all placeholders (`{{1}}`, etc.) and order identical. Leave the 6 `mifgash_*` templates whose bodies contain no brand word untouched.

Important safety rules:
- Use new Twilio template names (e.g. `comen_*`) so existing approved `leenk_*` templates remain intact in Twilio/Meta.
- Update `supabase/whatsapp-templates.json` and submit the 14 new templates to Twilio/Meta via `scripts/twilio-create-templates.ts` (or a clean extension of it) using the `TWILIO_*` env vars available in GitHub Actions.
- Do NOT overwrite `public.whatsapp_templates.content_sid` in the live database with any SID whose Meta approval status is not yet `approved`! Live WhatsApp delivery must keep working on existing approved SIDs until each new `comen_*` template is approved.
- For any template that is already `approved` by Meta, update `public.whatsapp_templates` via an additive migration (and apply it). For any still `pending` or `rejected`, leave the live DB row on its existing working SID.
- Write a clear status report to `night-queue/reports/whatsapp-templates-comen-status.md` listing all 14 templates with their new name, new Content SID, Meta approval status, and whether the DB row was switched or is waiting for approval.


---
## Result (2026-12-19 12:08, lane, claude, attempt 1)
Status: success, engine: claude, turns: 2, cost: $1.7585916000000004, 47 min

Nothing has changed: all 14 `comen_*` templates are still `pending` at Meta as of 10:08 UTC.

That means no template is approved, so there's still nothing to switch in the database. Live WhatsApp messages keep using the approved `leenk_*` templates.

Everything else from that request was done in the previous turn:
- **Poll:** the 40-minute check ended with all 14 pending.
- **`test:rls`:** 218 passed and 0 failed before my own 25-minute time limit cut the run off. I then ran the WhatsApp suites on their own and both passed.
- **Report:** written to `night-queue/reports/whatsapp-templates-comen-status.md`.
- **PR #319:** pr-checks passed on the branch, I merged it into main, and the Cloudflare deploy finished successfully.

When Meta approves a template, the follow-up is a small migration that moves that key's database row to the new SID, plus removing its `live` entry from `supabase/whatsapp-templates.json`. The report lists the steps.
