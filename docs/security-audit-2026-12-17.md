# Security audit — 2026-12-17

Store-submission pass over row-level security, Edge Functions, Storage, and secrets in git history and config. Live project `splafkvueovbfavyllfd`. No secret values are written here; findings name the file and line, or the Auth setting, only.

## How this was checked

- Every `public` table and the `avatars` policies were read from the live catalog (`pg_policies`, column grants, function execute privileges), not only from migration files.
- Signed-in probes used throwaway logins `test-audit080-*@example.com` (student, pro, admin), deleted in the same run. The anon client had no `Origin` header, so it saw the public listing. Reads of tutor `502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa` were selects only.
- `git log -p --all` (685 commits) was scanned for `sbp_` tokens, private keys, `AKIA` keys, Postgres URLs with a password, and JWTs. The only JWT in history is the public anon key in `src/lib/config.ts`.
- `app.json` and `eas.json` contain the Expo project id and bundle id, not API secrets. No `.env` files are tracked.
- Auth settings were read from the Management API. Values that are credentials were not recorded.

No critical or high finding. Nothing in this change alters an existing RLS policy, grant, or Auth setting.

## Medium

### Contact rate limit trusts client IP headers

`supabase/functions/contact/index.ts:77-80`

The function allows 5 saves an hour per hashed IP. It prefers `cf-connecting-ip`, and if that header is missing it uses the first hop of `x-forwarded-for`. Callers can send both headers. On a proxy that appends to `x-forwarded-for` instead of replacing it, the first hop is the caller’s value. Supabase’s own Turnstile example was corrected for this reason: do not use the first `x-forwarded-for` hop for a limit. This audit did not deploy an echo function, so it did not prove whether the hosted gateway overwrites `cf-connecting-ip`.

Impact: a script can rotate the header, skip the 5/hour cap, and fill `contact_messages` plus the admin mailbox (SMTP quota). The 3-second `elapsedMs` check (`contact/index.ts:64-67`) is also client-supplied, so it does not stop a script. CORS still allows only the Pages origin, `http://localhost`, or no `Origin` (`contact/index.ts:15-20`).

Fix (not applied): rate-limit on `cf-connecting-ip` only after a hosted request shows the gateway overwrites it, and put every request with no platform IP in one shared bucket. Do not fall back to `x-forwarded-for`. A wrong change would either leave the bypass in place or put every native caller in one bucket and lock the form. Left unchanged.

## Low

### Lesson-reminder errors used to return Postgres text

`supabase/functions/send-lesson-reminders/index.ts:52-55` (and the same shape at lines 74-77, 86-89, 99-102, 113-116)

The function is deployed with JWT verification off and is gated by `x-cron-secret` (`index.ts:34-35`, compare in `supabase/functions/cronSecret.ts:16-19`). On a database error it returned `error.message` in the body. Anyone who already has the cron secret would see Postgres detail (constraint names, and sometimes values).

Fix in this change: the response body is empty and the log line is a fixed string plus `error.code`. `deploy.yml` does not redeploy Edge Functions, so the live function (version 9 at audit time) still returns the old body until `send-lesson-reminders` is deployed again. `send-tutor-notices` already returns fixed strings (`supabase/functions/send-tutor-notices/index.ts:84` and `:1037`).

### Stale Auth redirect host

Auth `uri_allow_list` (dashboard, not in the repo) includes `https://k4vwm25nw7-code.github.io/yedalio/**` next to `https://mifgash-il.pages.dev/**`, `http://localhost:8081/**`, and `mifgash://**`. A HEAD request to that GitHub Pages URL returned 404. The wildcard stays on the allow list, so a magic-link `redirect_to` there is accepted. Today the code in the URL is sent to GitHub’s 404. If that path is published later, the page receives the one-time code.

Impact: auth codes for a link that uses that redirect can leave the app origin. Not used by the current app (`src/lib/otp.ts` sends users back to the Pages origin or `mifgash://`).

Fix (not applied): remove the `github.io` entry from the allow list. That is a live Auth change, so it was left for a separate change. `site_url` is `https://mifgash-il.pages.dev`.

### Trigger function still executable by anon

`supabase/migrations/0033_bagrut_units.sql:23-46` defines `tutors_bagrut_units_prune()` and never revokes execute. Live privileges: `PUBLIC`, `anon`, and `authenticated` can execute it. It is `SECURITY INVOKER`, returns `trigger`, and only rewrites `NEW` inside the tutor trigger (`0033_bagrut_units.sql:48-50`). Called as an RPC it errors because `NEW` is not set. It does not read or write rows on its own.

Fix (not applied): `revoke all on function public.tutors_bagrut_units_prune() from public, anon, authenticated`. That changes existing grants, so it was not shipped in this PR.

### `tutor_is_listable` tells anon whether any id has a calendar

`supabase/migrations/0046_hide_incomplete_tutors.sql:11-23`

The function is `SECURITY DEFINER` and granted to `anon`. It returns true when that id has a lesson type and a weekly rule, including tutors the anon select policy hides (pending, rejected, test, not listable). It does not return the row.

Impact: low. UUIDs are not enumerable. The select policies still require `status = 'approved'` and the other listing rules (`0046_hide_incomplete_tutors.sql:45-50`).

Fix (not applied): return false unless the tutor is approved and not a hidden test tutor. That changes a helper the select policies call, so it was left out of this PR.

### Reports can enqueue unlimited admin mail

`supabase/migrations/0065_content_reports_and_blocks.sql:33-35` and `:67-78`

Any signed-in user can insert a report for any `target_id`. There is no per-user cap. Each insert queues `content_report_emails`, and `send-tutor-notices` mails `CONTACT_TO`. The reporter cannot read the row back (admin select only). Probes: anon gets `42501`; a student select returns no rows; an admin select is allowed.

Impact: mailbox spam, not a data leak. Details are capped at 1000 characters.

Fix (not applied): a before-insert trigger that allows a small number of reports per reporter per hour. Not shipped here so this PR stays free of new migrations while other lanes are numbering files.

### OTP and session settings (dashboard)

These are residual, not code defects. Captcha is off (`security_captcha_enabled`). Email codes are 6 digits and valid for 3600 seconds; verify is capped (`rate_limit_verify` 30, `rate_limit_otp` 30). SMS codes are 6 digits, valid for 60 seconds, with `sms_max_frequency` 5 and `rate_limit_sms_sent` 30. Anonymous sign-in is off. Access tokens last 3600 seconds; refresh rotation is on; session timebox and inactivity timeout are 0, so a refresh token lasts until it is revoked or reused outside the reuse interval.

Store-review phones `972509990040` and `972509990041` have fixed SMS codes in `sms_test_otp` until `2027-12-31` (see `docs/store-review-login.md`). The codes are only in Auth config. They were not copied into this doc. Anyone who learns a code can sign in as that reviewer until the map entry is removed. The pro login is a test tutor and is excluded from the public listing.

Fix when review is finished: delete the `sms_test_otp` entries. Do not turn captcha on until the app sends a captcha token; the clients do not today.

## Checked and sound

### RLS

All 35 `public` tables have RLS enabled. Twelve tables have RLS and no policies, so `anon` and `authenticated` see nothing. They are the outboxes and `family_invites`: `admin_tutor_notice_emails`, `contact_messages`, `content_report_emails`, `family_booking_emails`, `family_invites`, `lesson_reminder_emails`, `lesson_reminders_sent`, `tutor_alert_emails`, `tutor_approval_emails`, `tutor_booking_emails`, `tutor_cancel_emails`, `tutor_rejection_emails`. Live probe: anon and a student both get `42501` on `contact_messages`.

There are no views in `public`. No table is in the `supabase_realtime` publication. `cron.job` has RLS `username = current_user`, and `anon` has no `USAGE` on schema `cron`. Cron commands read the cron secret from Vault; the command text does not embed a JWT or a `sbp_` token. Vault is not granted to `anon`.

Every `SECURITY DEFINER` function in `public` sets `search_path`. `is_admin()` reads `profiles.role` (`supabase/migrations/0001_init.sql:54-64`), not `user_metadata`. `profiles.role` is not in the update grant (`0001_init.sql:212`). A student `update` of `role` returned `42501`. A pro `update` of `tutors.status` returned `42501` and the row stayed `pending`.

| Data | anon | student | pro | admin |
| --- | --- | --- | --- | --- |
| Approved, listable tutors (contact included) | select | select | select | select |
| Own tutor row, including pending | no | only if that login is the tutor | select/update own columns | select all |
| `tutor_private` (payment link and phone) | no | only with a confirmed booking for a family profile | own row | select |
| `bookings` | no | family profiles via `can_access_student` | own `tutor_id` | select |
| `profiles` | no | own row, `full_name` only | own row | select |
| `student_profiles`, favorites, family | no | own family (`can_access_student` / `my_family_id`) | own family only (a pro login is also a parent) | not widened; admin uses definer RPCs |
| `reviews` | select on approved tutors; no `student_id` | insert only through the policy / `upsert_review` | same | delete |
| `user_blocks` | no | own rows | own rows | no extra policy |
| `content_reports` | no | insert as self; no select | insert as self; no select | select and close |
| `push_tokens` | no | own select/delete; insert only via `register_push_token` | same | no extra policy |
| Outbox and `contact_messages` | no | no | no | no |

Public tutor phone, email, and WhatsApp on an approved profile are intentional (`supabase/migrations/0007_tutor_photo_contact.sql:16`). `is_test` is not granted to `anon`, so a request that asks for it fails with `42501`.

Live anon listing at audit time: 14 tutors, 13 with `is_demo`, plus `502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa` (`is_demo` false, display name `בדיקה בדיקה`), and no one else.

`bookings` has no insert or update grant for `authenticated`; writes go through `book_slot`, `set_booking_status`, and `reschedule_booking`. Payment URLs are allow-listed in the app (`src/lib/domain.ts:692` and `:993-1007`). The database check is still “https host” (`supabase/migrations/0001_init.sql:33`). All 13 stored `payment_url` values match the app allow list. A client that skipped `visiblePaymentUrl` could show another https URL a tutor wrote with the API. The app does not.

`/login?next=` accepts only a single-slash path (`src/lib/nav.ts:61-64`).

### Edge Functions

Four functions, all `verify_jwt: false` (required for the contact form, one-click unsubscribe, and cron):

| Function | Gate |
| --- | --- |
| `contact` | CORS, JSON, 8 KB, honeypot, validation in `contact.ts` (control characters rejected, so `replyTo` cannot inject headers), IP hash, service role only on `contact_messages` |
| `unsubscribe-tutor-alert` | 192-bit token, no JWT; unknown tokens still return 200 (`unsubscribe-tutor-alert/index.ts:69-74`) |
| `send-lesson-reminders` | `x-cron-secret` compared by SHA-256 (`cronSecret.ts`) |
| `send-tutor-notices` | same cron header; fixed error strings |

### Storage

One bucket, `avatars`, public, 300 KB, JPEG/PNG/WebP (`supabase/migrations/0007_tutor_photo_contact.sql:119-124`). RLS is on. Policies allow a tutor to read, write, and delete only `<uid>/avatar.jpg`, and an admin to select and delete (`0007_tutor_photo_contact.sql:126-165` plus `avatars_select_admin`). Anon has table grants and no policy: a list of the bucket returned 0 objects, and an upload onto the real tutor’s path was rejected by RLS. Public URLs work only if the path is known; `photo_url` is constrained to that path (`0007_tutor_photo_contact.sql:79-83`).

### Secrets

History scan: no service-role JWT, no `sbp_` token, no private key, no `AKIA` key, no Postgres URL with a password. The anon key in `src/lib/config.ts:3-4` is the public client key. Workflows pass `SUPABASE_SERVICE_ROLE_KEY` and `CLOUDFLARE_API_TOKEN` through Actions secrets, not the repo. `scripts/check-secrets.sh` blocks a service-role JWT and `sbp_` tokens on push.

## Shipped in this change

Empty 500 bodies from `send-lesson-reminders` (see Low, first item). No migration. No RLS, grant, or Auth change.

## Left open on purpose

1. Contact IP fallback (`contact/index.ts:77-80`) until the hosted gateway’s header behaviour is confirmed.
2. Remove `https://k4vwm25nw7-code.github.io/yedalio/**` from the Auth redirect allow list (live Auth config).
3. Revoke execute on `tutors_bagrut_units_prune` (grant change).
4. Narrow `tutor_is_listable` (changes a helper used by select policies).
5. Per-reporter cap on `content_reports` (new migration; not taken while other lanes are adding files).
6. Remove store-review `sms_test_otp` entries after review.
7. Redeploy `send-lesson-reminders` so production matches the empty error body. The Pages workflow does not deploy functions.
