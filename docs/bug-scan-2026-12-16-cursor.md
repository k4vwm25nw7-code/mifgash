# Bug scan 2026-12-16 (Cursor)

Read-only pass over the current tree (`AGENTS.md`, `STORE.md`, app routes, auth, edge functions, migrations through `0063`, store config). No files were changed. Live Auth settings, cron history, and a native build were not re-checked from this session.

## Summary (counts by severity, top blockers)

| Severity | Open |
|---|---|
| P0 | 2 |
| P1 | 2 |
| P2 | 2 |
| P3 | 6 |

Top blockers before submission: there is still no reviewer login, and there is still no in-app way to report or block user content. Before a native build is reviewed, `mifgash://**` has to be on the Supabase redirect allow-list (still an open item in `STORE.md`). A rejected pro who edits the profile and returns to `pending` does not send a new admin email.

The live-smoke failure that names `502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa` is a stale script, not bad data. That profile is the one public non-demo tutor search is supposed to show. On this checkout the script already allow-lists that id, and the failure-report step calls `github.rest.issues.create`. A log line `createIssue is not a function` comes from an older copy of the workflow.

## Findings, prioritized

### P0 — No reviewer account for App Store or Play

- **Area:** store / auth
- **Evidence:** `STORE.md` (review-account section) says the plan exists and the accounts were not created. Sign-in only sends a real one-time code (`src/lib/otp.ts`, `sendCode` / `verifyCode`). Browsing works signed out; booking, family, dashboard, and account deletion require a session.
- **Root cause:** There is no mailbox, fixed code, or review login. Apple 2.1 and the Play app-access form both need a way in.
- **Suggested fix:** Create a dedicated review mailbox (and a parent plus an approved pro with lesson types and hours, hidden from public search). Put the address in the review notes. Do not add a code bypass in the app.

### P0 — Users cannot report or block user content

- **Area:** store / reviews and profiles
- **Evidence:** Reviews are public after a completed confirmed lesson (`upsert_review` in `supabase/migrations/0025_reviews_per_student.sql`, around the `ends_at < now()` check) and render with a first name. `src/components/ReviewList.tsx` and `src/app/tutor.tsx` expose delete only for an admin. A search of `src/` finds no report or block action. The only user channel is the general `/contact` form. Admins can unlist a pro and delete a review.
- **Root cause:** Bios are gated by manual approval. Reviews and published profile text are not. Apple 1.2 asks for a report path, a block path, and a stated response time for user-generated content.
- **Suggested fix:** Add "דיווח" on each review and on the pro profile (prefill `/contact` with the id). Let a signed-in user hide that pro or review on their own device. Say in the terms how fast reports are handled.

### P1 — A rejected pro who edits the profile does not email the admin

- **Area:** pro / admin email
- **Evidence:** `tutors_enqueue_admin_notice` runs `after insert` only (`supabase/migrations/0038_admin_new_tutor_notice.sql`, trigger at the bottom of the file) and uses `on conflict do nothing`. `tutors_resubmit_rejected` (`supabase/migrations/0050_rejected_tutor_resubmit.sql`, lines 108–139) sets `status` back to `pending` and deletes the rejection reason. It does not touch `admin_tutor_notice_emails`. There is no later migration that adds a resubmit notice. The first insert row stays sent, so the primary key blocks another insert.
- **Root cause:** The admin outbox is insert-only. A first registration is queued. A resubmit is not.
- **Suggested fix:** On `rejected → pending`, upsert `admin_tutor_notice_emails` with `claimed_at` and `sent_at` cleared and `attempts` reset to 0. New registrations already have the insert trigger and the sender in `send-tutor-notices`.

### P1 — Native magic-link redirect is still an open setup item

- **Area:** auth / iOS and Android
- **Evidence:** Email OTP sets `emailRedirectTo` to `Linking.createURL('/login')` on native, which is `mifgash://login` (`src/lib/otp.ts` line 18). `STORE.md` and `README.md` still list adding `mifgash://**` to the Supabase auth redirect allow-list as undone. The six-digit code does not need that redirect.
- **Root cause:** The allow-list is not in the repo. Until it includes the app scheme, the backup link in the mail cannot return into the app.
- **Suggested fix:** Add `mifgash://**` in the Auth redirect allow-list before the first store build. Confirm with one magic link on a dev build.

### P2 — Approval does not require weekly hours, and the mail overclaims

- **Area:** admin / search / email
- **Evidence:** `admin_set_tutor_status` refuses approval only when there is no lesson type (`supabase/migrations/0050_rejected_tutor_resubmit.sql` lines 82–85). `tutor_is_listable` also requires a weekly-hours row (`supabase/migrations/0046_hide_incomplete_tutors.sql` lines 17–19), so anon search hides the profile. `tutors_enqueue_alert_emails` queues subscriber mail and the approval mail on the status change (`supabase/migrations/0037_tutor_approval_emails.sql` lines 40–42), with no listable check. `buildTutorApprovedEmail` says the profile is already in search (`supabase/functions/send-tutor-notices/notices.ts` line 624). Adding hours later does not fire that trigger (`after update of status`). The admin card does show "חסרות שעות פעילות" (`src/lib/domain.ts` around line 1900).
- **Root cause:** Approval, listing, and the "you are in search" mail use three different rules.
- **Suggested fix:** Require weekly hours inside `admin_set_tutor_status`, or block the approve action in the sheet while the hours chip is missing. Send subscriber alerts when the profile first becomes listable. Change the approval sentence so it does not claim the profile is in search until it is listable.

### P2 — The approval email does not re-check status when it is sent

- **Area:** email
- **Evidence:** The approval loop loads only `display_name` (`supabase/functions/send-tutor-notices/index.ts` lines 407–414) and sends. The rejection loop on the same function loads `status` and skips the send unless the row is still `rejected` (lines 455–462).
- **Root cause:** A pro approved and then unlisted inside the 10-minute cron gap still gets "הפרופיל שלך במפגש אושר".
- **Suggested fix:** Select `status` and mark the outbox row done without sending unless it is `approved`.

### P3 — Cron secret compare is not timing-safe

- **Area:** edge functions
- **Evidence:** `supabase/functions/send-tutor-notices/index.ts` line 65 and `supabase/functions/send-lesson-reminders/index.ts` line 33 use `!==` on `x-cron-secret`. `send-whatsapp-otp` already uses a digest and `timingSafeEqual`.
- **Root cause:** The two scheduled functions compare the secret with a short-circuiting string compare.
- **Suggested fix:** Use the same digest and `timingSafeEqual` as the WhatsApp hook.

### P3 — One failed claim aborts the rest of `send-tutor-notices`

- **Area:** email
- **Evidence:** Each queue claim does `if (claimError) return new Response(..., { status: 500 })` before the next queue (first one at `send-tutor-notices/index.ts` line 88; the same pattern repeats for alerts, bookings, approval, rejection, admin, family, reminders, and contact).
- **Root cause:** A single PostgREST error skips every later outbox in that run. The next cron retries them.
- **Suggested fix:** Log that queue, continue with the others, and return 500 only after the run if any queue failed.

### P3 — Push permission is requested immediately after sign-in

- **Area:** notifications / store
- **Evidence:** `src/lib/auth.tsx` lines 69–71 call `registerForPush()` whenever `userId` is set. `src/lib/push.native.ts` lines 32–33 calls `requestPermissionsAsync()` with no in-app explanation. `STORE.md` still lists APNs and FCM keys as not set up. `eas.json` has no `submit` block.
- **Root cause:** The prompt is tied to session start. Store push credentials are outside the repo.
- **Suggested fix:** Ask after the first booking or from a settings row, with one Hebrew sentence about lesson reminders. Add APNs/FCM before relying on push in review.

### P3 — Booking and lesson screens say "המורה" for every category

- **Area:** copy
- **Evidence:** Category terms exist (`domainTerms` in `src/lib/domain.ts`). Booking and lesson UI still hardcodes the tutor role, including `src/app/book.tsx` (confirmation and the note label), `src/app/(tabs)/my-bookings.tsx` (payment link and cancel fallback "המורה"), and `src/app/(tabs)/dashboard.tsx` (reschedule waiting copy). The join wizard itself uses "בעלי מקצוע" (`src/app/become-pro.tsx`).
- **Root cause:** Those screens never take the category term.
- **Suggested fix:** Use the profile's domain terms (or a neutral "בעל המקצוע") on those strings.

### P3 — The privacy page names WhatsApp

- **Area:** legal copy
- **Evidence:** `src/app/privacy.tsx` line 18 lists contact channels as "טלפון, מייל, וואטסאפ". `src/app/terms.tsx` does not name a vendor. Payment copy on both pages says payment is outside the app and names no processor.
- **Root cause:** The contact sentence uses the product name.
- **Suggested fix:** Describe it as a messaging number the pro chooses to publish, without the brand.

### P3 — Changing only gender does not resubmit a rejected profile

- **Area:** pro / admin
- **Evidence:** The profile form writes `gender` (`src/app/become-tutor.tsx` around lines 498–499 and `GenderChoice`). `tutors_resubmit_rejected` lists the columns that flip `rejected` back to `pending` (`supabase/migrations/0050_rejected_tutor_resubmit.sql` lines 118–136) and does not include `gender`. Migration `0056_tutor_gender.sql` adds the column and says it does not change triggers.
- **Root cause:** A gender-only save on a rejected fitness profile stays `rejected`, so it never re-enters the admin queue.
- **Suggested fix:** Add `gender` to that `is distinct from` list.

### P3 — Phone-only sessions would show a blank or "undefined" address

- **Area:** auth UI
- **Evidence:** With `EXPO_PUBLIC_WHATSAPP_AUTH=true`, `/login` renders ``התחברת עם ${session.user.email}`` (`src/app/login.tsx` line 42). A missing email becomes the word `undefined`. The profile row renders `{session.user.email}` (`src/app/(tabs)/profile.tsx` line 301), which is blank. The flag is off unless that env var is `true` (`src/lib/whatsappAuth.ts`). Deployed builds are documented to keep it off.
- **Root cause:** Both screens assume an email identity.
- **Suggested fix:** Before turning the flag on, show `session.user.phone` when `email` is null.

### Live smoke (not an open defect on this tree)

- **Area:** CI
- **Evidence:** `scripts/live-smoke.mjs` lines 76–97 allow `502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa` via `KNOWN_REAL_TUTOR_IDS`. `tests/unit/liveSmoke.test.ts` expects that row to pass. `.github/workflows/live-smoke.yml` lines 51–56 call `github.rest.issues.create`.
- **Root cause of the quoted failure:** The data matches the project rule (13 demo tutors plus that profile). An older script treated every non-demo approved id as a leak, which produced `non-demo approved tutor visible to anon: 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`. An older workflow called `github.rest.issues.createIssue`, which is not an Octokit method, so the report step threw. This checkout has both fixes.
- **Suggested fix:** Re-run the workflow on current `main`. If it still prints `createIssue`, the run is not this file.

## Store readiness checklist

| Requirement | Status | Evidence |
|---|---|---|
| In-app account deletion (Apple 5.1.1(v)) | OK | Profile row "מחיקת חשבון" (`src/app/(tabs)/profile.tsx` line 318) opens `src/app/delete-account.tsx`, which calls `deleteMyAccount`. Not exercised on a native build in this pass. |
| Web account-deletion URL (Google Play) | OK | Signed-out `/delete-account` lists the steps, what is deleted, and what is kept, and links to contact (`src/app/delete-account.tsx` lines 140–154). Public URL in `STORE.md`: `https://mifgash-il.pages.dev/delete-account`. |
| Privacy policy URL and in-app link | OK | `LegalLinks` on login and profile (`src/components/LegalPage.tsx`). Public URL `/privacy`. |
| Privacy policy matches collected data | OK with one copy issue | Family, children, favorites, alerts, the pro's private student list, punch cards, emails, and minors are in `src/app/privacy.tsx`. Reviews are described as first name only. P3: the word "וואטסאפ". |
| Terms | OK | `src/app/terms.tsx`, linked beside privacy. No report-handling time (see P0). |
| Demo / review account | Missing | `STORE.md` review-account section. See P0. |
| Sign in with Apple | OK (not required) | No Google, Facebook, or other third-party login. Email code, plus phone only if `EXPO_PUBLIC_WHATSAPP_AUTH=true`. |
| Payments / IAP | OK | No in-app purchase. Payment fields are optional (`become-pro` banner; `optionalPaymentUrl`). Punch cards are a counter (`0062_student_punch.sql`). |
| User content: report, block, moderation | Missing | Admin unlist and review delete exist. No user report or block. See P0. |
| Support contact | OK | `/contact` and `LegalLinks`. Support URL in `STORE.md`. |
| Permission usage strings | OK | Hebrew `photosPermission`; camera and microphone set to `false` in `app.json`. |
| Android `SYSTEM_ALERT_WINDOW` | Unknown | `STORE.md` says React Native adds it. `app.json` has no `blockedPermissions`. No release manifest was generated here. |
| Encryption export | OK | `ios.config.usesNonExemptEncryption: false` in `app.json`. |
| Account deletion, privacy, terms public URLs | OK | Listed in `STORE.md` as 200. Not re-fetched in this pass. |
| `eas submit` config | Missing | `eas.json` has build profiles only. Fine if you submit by hand. |
| Push (APNs / FCM) | Unknown | Keys are not in the repo (`STORE.md`). See P3. |
| Native magic-link redirect | Missing | `STORE.md` checkbox and `src/lib/otp.ts` line 18. See P1. |
| Tracking / ATT | OK | No ads or analytics SDK in `app.json`. |
| Age rating / minors | Unknown | Child logins exist. Privacy has a minors section. The store questionnaire still has to be answered as not for children. |
| Screenshots 6.9" and Play feature graphic | Missing | `STORE.md` screenshot section. |
| New-tutor admin email on first insert | Unknown (code present) | Insert trigger in `0038_admin_new_tutor_notice.sql` and a sender in `send-tutor-notices`. Live delivery was not queried. Resubmit is the gap in P1. |
| Slash gender in UI | OK | `תלמיד/ה` is a stored placeholder. Display maps it to "ללא שם" (`reviewerName`, `familyLabels.ts`). |
| Payment method required | OK | Not required to join, get approved, or book. |
| Safe area / keyboard / Android back | OK in code | `ScreenShell` uses safe-area padding and iOS `KeyboardAvoidingView`. Become-pro uses `usePreventRemove` plus `backStaysInWizard` (`src/lib/tutorJoin.ts` lines 36–38). Not verified on a device. |
| 404 | OK in code | `src/app/+not-found.tsx` ("הדף לא נמצא") with a path back to search. |
| Secrets in the client | OK | `src/lib/config.ts` holds the project URL and the anon key. Service role stays in edge functions and `scripts/lib/supabase-admin.mjs` (file outside the bundle). |
