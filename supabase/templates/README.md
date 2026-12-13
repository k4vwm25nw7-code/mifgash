# Auth email templates

HTML bodies for Supabase Auth mailer templates (confirmation, magic link, invite, recovery, and notification emails).

Wording matches the live project backup in `auth-mail-templates-before.json`. RTL structure uses inline `dir` and `direction`/`text-align` on a presentation table and text blocks so clients like Gmail render Hebrew correctly.

Apply to the hosted project with the Supabase Management API (or dashboard **Authentication → Email Templates**), not via `supabase/config.toml` in this repo.