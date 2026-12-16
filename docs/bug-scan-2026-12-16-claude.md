# Pre-store bug scan, 2026-12-16 (Claude Code)

Scope: `main` at 17c38e6 plus the live web app (https://mifgash-il.pages.dev), read-only. I read the code (client flows, migrations and RLS, Edge Functions, store config) and ran the existing checks. I did not start EAS or native builds. An independent Cursor scan is in `docs/bug-scan-2026-12-16-cursor.md`.

Checks on main: `npx tsc --noEmit` OK; `npx expo lint` 0 errors, 1 warning (`src/app/(tabs)/index.tsx:340`, missing `setQuery` dependency; the callback is stable, so it is harmless); `npm test` 545 pass, 0 fail. Live pages `/`, `/privacy`, `/terms`, `/delete-account`, `/contact`, `/login`, `/become-pro` and `/tutor?id=…` return 200, and an unknown path returns 404.

Severity: **P0** store blocker, data loss or security · **P1** broken flow · **P2** functional bug · **P3** minor or UX.

## Summary

| Severity | Count |
|---|---|
| P0 | 4 |
| P1 | 2 |
| P2 | 4 |
| P3 | 9 |

## Store readiness checklist

| Requirement | Status | Evidence |
|---|---|---|
| In-app account deletion (Apple 5.1.1(v)) | OK | Profile → "מחיקת חשבון" (`src/app/(tabs)/profile.tsx:318`) → `src/app/delete-account.tsx`, with copy for each role and `delete_my_account` RPC. Still needs one test on a native build. |
| Web account-deletion URL (Google Play) | Missing | `/delete-account` returns 200, but a signed-out visitor only sees "כדי למחוק חשבון יש להתחבר תחילה" (`delete-account.tsx:120-125`). There are no steps, no list of what is deleted or kept, and no way to ask for deletion without signing in. See P0-3. |
| Privacy policy: public URL and link in the app | OK | `/privacy` is live. `LegalLinks` appears on login (`login.tsx:53`) and on profile (`profile.tsx:281,320`). The visible text names no vendors. |
| Privacy policy accuracy and completeness | Missing | See P0-4. |
| Terms | OK | `/terms` is live and linked next to privacy. |
| Demo account for reviewers | Missing | `STORE.md:139` ("תוכנית בלבד, לא נוצר"). Sign-in is a one-time code only (`src/lib/otp.ts`). See P0-1. |
| Sign in with Apple (4.8) | Not required | There is no third-party or social login, only an email (or phone) code. |
| Payments / IAP | OK | Lessons are paid directly to the pro, outside the app. No payment method is required. Punch cards are only a counter. |
| User content: report, block, moderation (Apple 1.2) | Missing | Admins can delete reviews and unlist tutors, but users cannot report or block reviews or profiles. See P0-2. |
| Support and contact | OK | `/contact` is live and linked from `LegalLinks`. |
| Permission usage strings | OK | Hebrew `photosPermission`; camera and microphone are off (`app.json`). |
| Android permissions | Check | `STORE.md:20` lists `SYSTEM_ALERT_WINDOW` (from React Native). It is not needed in release; consider `android.blockedPermissions`. |
| Encryption export | OK | `ios.config.usesNonExemptEncryption: false`. |
| Icons and splash | OK | `npm run check:store-assets` passes. |
| Version and build numbers | OK | 1.0.0 / 1, with remote app versions and `autoIncrement` in the production profile. |
| `eas submit` config | Missing | `eas.json` has no `submit` section. This is fine if submitting by hand. |
| Push (APNs/FCM keys, prompt timing) | Unknown | The keys are not configured (STORE.md). Permission is asked right after sign-in with no explanation first (`src/lib/push.native.ts:32`). |
| Native magic-link redirect | Unknown | `mifgash://**` must be on the Supabase auth redirect allow-list (STORE.md checklist). |
| Tracking / ATT | Not required | No analytics, ads or tracking SDKs. |
| Age rating / minors | Unknown | Child logins exist (v6 families). Answer the age rating and Families questions to match. Privacy does not mention minors (P0-4). |

## P0: store blockers, data loss, security

### P0-1 No way for an App Store or Play reviewer to sign in
- **Area:** store / auth
- **Evidence:** `STORE.md:139-145` lists options, none of them done. `src/lib/otp.ts` only sends real one-time codes by email (and by phone when the flag is on). There is no review account.
- **Root cause:** there is no reviewer path. Apple guideline 2.1 requires a working demo account, and Play's App access form needs one too.
- **Suggested fix (least risk):** create a dedicated review mailbox and give the reviewer its login in the review notes (option 3), plus a prepared parent account and an approved non-demo pro with lesson types and hours. Do not add a code bypass to the app.
- **Status:** not fixed (needs an account and a decision from Gilad).

### P0-2 Users cannot report or block content (Apple 1.2)
- **Area:** store / user content
- **Evidence:** `src/components/ReviewList.tsx` and `src/app/tutor.tsx` have no report or block action. The only channel is the general `/contact` form.
- **Root cause:** the app publishes user content (reviews, pro bios and photos) without the report and block mechanisms Apple requires for UGC apps.
- **Suggested fix:**
  1. Add a "דיווח" link on each review and on the pro profile that opens `/contact` with the category and the id prefilled.
  2. Let a user hide a review or pro for themselves (block).
  3. State in the terms how fast reports are handled.
- **Status:** not fixed (a product and UI change, too large for tonight; needs Gilad's decision on block behaviour).

### P0-3 The Google Play account-deletion URL does not explain deletion to signed-out visitors
- **Area:** store / account deletion
- **Evidence:** `src/app/delete-account.tsx:120-125` shows only a sign-in prompt when there is no session.
- **Root cause:** Play requires a web URL where people can request deletion and see which data is deleted and which is kept, without needing the app.
- **Suggested fix:** when signed out, also show the steps (sign in → profile → מחיקת חשבון), what is deleted and what is kept (past lessons are anonymised and reviews stay without a name), and a link to `/contact` to request deletion without signing in.
- **Status:** see the PR list at the end.

### P0-4 The privacy policy is inaccurate and incomplete
- **Area:** store / legal
- **Evidence:** `src/app/privacy.tsx`.
  - Line 27 says "ביקורות מוצגות בלי לציין מי כתב אותן", but reviews show the writer's first name (`src/components/ReviewList.tsx:42`, `student_first_name`).
  - It does not mention:
    - family and student profile names, including children's names, and parent and child logins (`student_profiles`, `family_members`)
    - favorites
    - new-pro email alerts (`tutor_alerts`)
    - the pro's private student list with third-party phone numbers (`tutor_students.phone`, `parent_phone`, `parent_name`)
    - lesson notes and punch cards
    - email notices and reminders
    - minors
- **Root cause:** the policy was not updated as v6+ features shipped. Apple 5.1.1 and Play Data safety require the policy to match what is collected.
- **Suggested fix:** correct the reviews sentence and add paragraphs for the missing data and for minors (a parent creates and manages child logins).
- **Status:** see the PR list at the end.

## P1: broken flows

### P1-1 Scheduled "Live smoke" fails, and its failure report step crashes
- **Area:** CI / monitoring
- **Evidence:**
  - Runs 49846425886 and 49798914223 report `non-demo approved tutor visible to anon: 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`.
  - The "Report failure" step then throws `TypeError: github.rest.issues.createIssue is not a function`.
- **Root cause:**
  - **The script is stale; the data is correct.** `checkApprovedTutorsAreDemoOnly` in `scripts/live-smoke.mjs:80-96` rejects every non-demo approved tutor, but the project rule expects Gilad's real profile next to the 13 demo tutors. Live anon REST returns exactly 13 demo tutors plus that id.
  - `.github/workflows/live-smoke.yml` calls `github.rest.issues.createIssue`. The Octokit method is `github.rest.issues.create`.
- **Fix:**
  - Allow-list the known real id (`KNOWN_REAL_TUTOR_IDS`); any other non-demo approved tutor still fails.
  - The workflow line must change to `issues.create`. The Actions token cannot push workflow files (`refusing to allow a GitHub App to create or update workflow … without workflows permission`), so **Gilad must make this one-line change**.
- **Status:** script fixed in PR #173 (see the end for merge status). Workflow line not fixed (needs Gilad).

### P1-2 A rejected pro who fixes the profile never alerts the admin
- **Area:** pro / admin email
- **Evidence:**
  - `supabase/migrations/0038_admin_new_tutor_notice.sql:35-37` queues the admin email only `after insert on public.tutors`.
  - `0050_rejected_tutor_resubmit.sql` (`tutors_resubmit_rejected`) moves a rejected pro back to `pending` on edit, but queues nothing.
  - The `(tutor_id, channel)` row from the first insert is already marked sent.
- **Root cause:** the admin outbox is tied to INSERT only.
- **Effect:** resubmitted profiles wait in pending with no notice to Gilad. New registrations do send the admin email: the insert trigger skips only `is_demo` and `is_test`, and `send-tutor-notices` sends to `CONTACT_TO`.
- **Suggested fix:** an additive migration with an after-update trigger on `rejected → pending` that upserts `admin_tutor_notice_emails` (`claimed_at = null, sent_at = null, attempts = 0`).
- **Status:** not fixed. It resets outbox rows, which is a permission-adjacent DB change, so it is left for Gilad.

## P2: functional bugs

### P2-1 A pro can be approved without weekly hours, which sends misleading emails
- **Area:** admin / email
- **Evidence:**
  - `admin_set_tutor_status` (`0050_rejected_tutor_resubmit.sql:83-84`) requires only a lesson type.
  - `tutor_is_listable` (`0046_hide_incomplete_tutors.sql`) also needs weekly hours.
  - On approval, `tutors_enqueue_alert_emails` queues alert emails linking to `/tutor?id=…`, which RLS then hides, so subscribers land on "not found".
  - The approval email (`supabase/functions/send-tutor-notices/notices.ts:~621`) says the profile is now shown in search.
  - When hours are added later, no alert goes out.
- **Suggested fix:** require weekly hours in `admin_set_tutor_status`, or show a warning on `/admin` before approving a pro with no hours.
- **Status:** not fixed. This changes an existing permissioned function, so it is for Gilad.

### P2-2 Android back in the become-pro wizard discards the whole draft
- **Area:** pro / Android
- **Evidence:** `src/app/become-pro.tsx` (~355-370). The steps are local state on one screen, and nothing intercepts back (no `usePreventRemove` or `BackHandler`).
- **Effect:** on step 3 of 4, the hardware or browser back button closes the wizard and loses everything entered.
- **Suggested fix:** use `usePreventRemove(step > 0, …)` to go back one step.
- **Status:** not fixed.

### P2-3 The approval email does not re-check the pro's status at send time
- **Area:** email
- **Evidence:** `send-tutor-notices/index.ts:~367-421` reads only `display_name`. The rejection path does check the status (`:456-463`).
- **Effect:** a pro approved and then unlisted within the 10-minute window still receives "אושר".
- **Suggested fix:** select `status` and mark the row done without sending unless it is `approved`.
- **Status:** not fixed (Edge Function deploy).

### P2-4 Admin sees "העדכון נכשל." after a status change that actually succeeded
- **Area:** admin
- **Evidence:** `src/app/admin.tsx:155-170`. `adminSetTutorStatus` and the following `fetchAdminData` reload share one `try`.
- **Suggested fix:** catch the reload on its own.
- **Status:** not fixed.

## P3: minor and UX

1. **"עד 1 שעות" and "עד 0 שעות" on my lessons.** `src/app/(tabs)/my-bookings.tsx:493` interpolates the number directly. The fix is to reuse `cancelBeforeLessonPhrase(hours, { reschedule: true })` from `domain.ts:1320`. Status: see the PR list.
2. **A malformed `?id=` shows a load error whose retry can never succeed.** Affects `tutor.tsx:500`, `book.tsx:130` and `tutor-student.tsx`. Postgres rejects the non-UUID with 22P02. Treat an invalid id as not found before querying.
3. **Pro management screens say "תלמידים/שיעורים/מורים" for every category.** Affects `tutor-students.tsx`, `tutor-student.tsx`, `dashboard.tsx`, `become-tutor.tsx`, `availability.tsx` and `TutorStudentSheet.tsx`. Fitness pros should see their category terms or neutral wording; the terms are already in `CATEGORY_TEMPLATES[domain].terms`.
4. **Booking-flow copy hardcodes "המורה"** in `book.tsx`, `tutor.tsx`, `my-bookings.tsx` and `BookingCard.tsx`, while `tutor.tsx` already uses the category terms for its booking button.
5. **Phone-only accounts show "undefined" or an empty sign-in address.** Only when `EXPO_PUBLIC_WHATSAPP_AUTH=true`: `login.tsx:42`, `profile.tsx:301`. Fall back to `session.user.phone`.
6. **The cron secret comparison is not timing-safe.** Affects `send-tutor-notices/index.ts:65` and `send-lesson-reminders/index.ts:33`. Use a digest plus `timingSafeEqual`, as `send-whatsapp-otp` does.
7. **One failed claim in `send-tutor-notices` returns 500 and skips the remaining queues for that run.** They are retried 10 minutes later.
8. **The push permission prompt fires right after sign-in with no explanation** (`src/lib/auth.tsx:70`, `src/lib/push.native.ts:32`). Better: ask after the first booking.
9. **Lint warning:** `src/app/(tabs)/index.tsx:340` (`react-hooks/exhaustive-deps`, `setQuery`).

## Checked and OK

- RLS is enabled on every table.
- Every latest `security definer` function sets `search_path = ''`.
- Execute is revoked from anon except on the intended public functions (`tutor_stats`, `tutors_available_on`, `tutors_available_week`, `tutor_busy`, `tutor_is_listable`).
- `booked_by`, `student_id`, `student_profile_id` and `unsubscribe_token` are not granted for select.
- `tutor_private` is gated behind a confirmed booking.
- Outbox tables have no client grants. Live anon reads of `bookings`, the outboxes and `contact_messages` return nothing.
- Email HTML escapes every user value.
- The `contact` function has an origin allow-list, a size limit, a honeypot, a too-fast check and a rate limit.
- `unsubscribe-tutor-alert` needs the token for POST, and GET only redirects to the fixed app URL.
- The WhatsApp hook checks an HMAC signature with a timing-safe compare.
- `/login?next=` accepts internal paths only (`src/lib/nav.ts:61-64`).
- The client bundle holds only the URL and the anon key.
- No `window` or `localStorage` access during static render. Dates go through Asia/Jerusalem helpers.
- Bookings and favorites reset on sign-out and on profile switch. Sheets handle Android back and safe areas.
- Copy rules: no user-visible slash gender forms (`תלמיד/ה` is a database default that is replaced before display). No screen requires a payment method. Privacy and terms name no vendors.

## PRs

| PR | Finding | Status |
|---|---|---|
| #173 | P1-1 live smoke script | open, pending checks |
