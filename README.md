# Leenk (internal name Mifgash)

A Hebrew, mobile-first marketplace that connects Israeli students and parents with private tutors.

- Anyone can browse admin-approved tutors and filter by domain (לימודים or מוזיקה), region, level, subject, online/in-person, max price and "available on <date>" (at least one free slot that day). Music is a second domain (instruments and music levels). A tutor may teach both.
- Each tutor keeps a calendar on the availability screen: weekly hours per weekday (several ranges, so gaps are breaks), days off, lesson types (length and price in ₪), buffer between lessons, booking horizon, minimum notice, cancellation window, and auto-confirm or manual confirm (the default).
- On the tutor page a signed-in student picks a lesson type, a day and a free slot, adds an optional note and books it. The booking is `pending`, or `confirmed` straight away with auto-confirm. The database makes double booking impossible.
- Tutors see a day/week calendar of their bookings and confirm, decline, cancel or reschedule. Students see upcoming and past lessons in "my lessons" and can cancel or reschedule until the tutor's cancellation window starts.
- Tutors can upload one profile photo (cropped to a square in the browser) and add a mobile phone, email and WhatsApp. All are optional and shown publicly on the approved profile.
- After confirm, the student sees how the tutor asked to be paid (optional Bit/PayBox number, cash, and/or payment link). Payment happens outside the app.
- After a confirmed lesson has ended, the student can rate the tutor once (1-5 and a short text). The tutor page shows reviews and the average.
- Every tutor page has a share link (`/tutor?id=...`) with a copy button.
- New tutors stay pending until an admin approves them.
- Hebrew privacy policy and terms of use at `/privacy` and `/terms` (linked from the login screen and the menu). Users reach the operator through the in-app contact form at `/contact`.

All times are Israel time (Asia/Jerusalem), whatever the device's timezone.

It is an Expo (SDK 58) + expo-router static web export, installable as a PWA, backed by Supabase (auth by email magic link, Postgres with RLS). The look comes from design tokens in `src/components/theme.ts` (brand colours, Heebo type, spacing, radii, shadows) and shared loading/empty/error states in `src/components/States.tsx`. Tab and UI icons use a subset Ionicons font via `src/components/Icon.tsx`; after adding an icon name, run `node scripts/build-icon-font.mjs` (requires [fonttools](https://fonttools.readthedocs.io/) `pyftsubset`).

Live: https://mifgash-il.pages.dev/

## Run locally

```bash
npm install          # also installs the pre-push secret check (.githooks)
npm run web          # expo dev server; open http://localhost:8081/
```

Magic links redirect to the URL that requested them. The Supabase auth allow-list contains the Cloudflare Pages URL and `http://localhost:8081/**`.

## Build and deploy

```bash
npm run build:web    # static export to dist/ (+ 404.html fallback)
```

Pushing to `main` runs `.github/workflows/deploy.yml`, which type-checks, lints, runs unit tests and the secret scan, builds, and deploys `dist/` to Cloudflare Pages with Wrangler (repo secrets CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID).

Every four hours (and on demand) `.github/workflows/live-smoke.yml` runs `node scripts/live-smoke.mjs` against the live site and Supabase using only the public anon key from `src/lib/config.ts` (no secrets). It checks that the site bundle loads, that anon sees only demo approved tutors, and that `bookings` and outbox tables stay closed. On failure it opens or comments on a GitHub issue titled "Live smoke test failed". Run the same script locally with `node scripts/live-smoke.mjs`.

To preview the export locally:

```bash
npx serve dist -l 3000     # http://localhost:3000/
```

## Native app (iOS/Android)

The same code builds a store app (`com.mifgash.app`, name "Leenk", forced RTL). Native-only code lives in `*.native.ts` files.

```bash
npx expo start --ios        # iOS simulator (needs a Mac with Xcode)
npx expo start --android    # Android emulator (Android Studio)
npx expo start              # scan the QR code with Expo Go
```

Expo Go is fine for browsing, but it ignores forced RTL and cannot receive the `mifgash://login` magic link, so signing in needs a development build. Magic links on native use PKCE: open the link on the same device that requested it.

EAS profiles (`eas.json`, run with `npx eas-cli@latest build --profile <name>`):

- `development`: dev client (`expo-dev-client`), internal distribution, Android APK.
- `development-simulator`: the same, built for the iOS simulator.
- `preview`: a normal internal build (Android APK) for testers.
- `production`: store build; version codes live on EAS (`appVersionSource: remote`) and increment automatically.

### Release checklist

- [ ] **Gilad:** create an Expo account and run `npx eas-cli@latest init` (adds the project id).
- [ ] **Gilad:** Apple Developer Program ($99/year).
- [ ] **Gilad:** Google Play developer account ($25 one-time).
- [ ] Coordinator: add `mifgash://**` to the Supabase auth redirect allow-list (Management API).
- [ ] First development build on a device: check RTL mirroring (`textAlign: 'left'`, absolute offsets), Heebo weights, the keyboard on Android (edge to edge), magic-link sign-in, photo upload, adding a lesson to the calendar (.ics).
- [ ] **Gilad:** push credentials: the Expo project id above (the app skips push without it), an APNs key from the Apple Developer account (`eas credentials`, iOS), and FCM V1 credentials from a Firebase project for Android (`eas credentials`, Android). See [Push notifications](#push-notifications).
- [ ] **Gilad:** first TestFlight and Play internal-testing submission (`eas build --profile production`, then `eas submit`).

### Push notifications

The native app never asks for notification permission at sign-in: it asks after a booking or from the profile, below a Hebrew explanation, and then stores this device's Expo push token through the `register_push_token` RPC (table `push_tokens`); sign-out deletes it. Web does nothing. Without an EAS project id, permission or a token (simulators) registration silently does nothing.

The lesson reminder sender `supabase/functions/send-lesson-reminders` is deployed on project `splafkvueovbfavyllfd` (`--no-verify-jwt`, scheduled every 30 minutes). The source returns 403 without the `x-cron-secret` header matching `CRON_SECRET` and 204 unless `NOTIFY_PUSH_ENABLED=true`. That secret is unset, so a function deployed from this tree sends nothing. The copy already running was deployed earlier and still reads `PUSH_SENDER_ENABLED`; do not redeploy the function until an APNs key exists. It pushes the student and the tutor of each confirmed booking starting in 23-25 hours ("tomorrow") or in 0-2 hours, once per kind (`lesson_reminders_sent`), through the free Expo push service, and deletes tokens Expo reports as `DeviceNotRegistered`. The pure rules in `reminders.ts` are covered by `npm test`.

Migration `0016_reminder_cron.sql` schedules it every 30 minutes with `pg_cron` + `pg_net`; the job reads the secret `cron_secret` from Vault at run time (it must equal the function's `CRON_SECRET`; the Vault row is created by hand, never in a migration).

- Redeploy after changing the function: `supabase functions deploy send-lesson-reminders --no-verify-jwt --remote=splafkvueovbfavyllfd`.
- Check the last runs (expect 200): `select status_code, created from net._http_response order by created desc limit 5;`
- Stop scheduled runs: `select cron.unschedule('send-lesson-reminders');`

### Tutor cancellation emails

When the last login of a family deletes its account, `delete_my_account` cancels the family's upcoming lessons with `bookings.cancel_reason = 'student_account_deleted'` (the tutor's lesson card shows "בוטל: החשבון שהזמין את השיעור נמחק") and queues one row per lesson in the outbox `tutor_cancel_emails` (service_role only). When a tutor profile is approved for the first time, migration `0037_tutor_approval_emails.sql` queues one row in `tutor_approval_emails` (same service_role-only pattern; demo tutors are skipped; a second approval after rejection does not duplicate if the row still exists). The Edge Function `supabase/functions/send-tutor-notices` claims unclaimed rows from those outboxes (and from new-tutor alert subscriptions), emails the tutor's login address through Gmail SMTP on port 465 (Supabase Edge blocks 25 and 587), and marks `sent_at`. A failed send is not retried. Addresses at `example.com` and empty addresses are skipped. The pure text and address rules in `notices.ts` are covered by `npm test`.

Function secrets (set with `supabase secrets set NAME=... --project-ref splafkvueovbfavyllfd`, values never in the repo, a shell history or a log): `CRON_SECRET` (the same one the reminder sender uses), `NOTICE_EMAIL_ENABLED=true` (anything else makes the function return 204 and send nothing), `SMTP_USER` (the sending Gmail address) and `SMTP_PASS` (a Gmail app password). `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected by Supabase.

Migration `0024_family_leave.sql` schedules it every 10 minutes with `pg_cron` + `pg_net`, reading `cron_secret` from Vault like the reminder job.

- Deploy or redeploy: `supabase functions deploy send-tutor-notices --no-verify-jwt --project-ref splafkvueovbfavyllfd`.
- Stop scheduled runs: `select cron.unschedule('send-tutor-notices');`
- Gmail allows about 500 emails a day; a revoked app password makes every send fail (the card reason still shows).

### Contact form

`/contact` works signed in and signed out. The Edge Function `supabase/functions/contact` validates the message (rules in `contact.ts`, an exact copy of `src/lib/contact.ts` checked by `npm test`), drops honeypot hits and forms sent less than 3 seconds after opening, allows 5 messages an hour per salted IP hash, saves the message in `contact_messages` (migration 0027, service_role only; `user_id` is set when the caller sends a valid user token) and mails it as plain text through Gmail SMTP on port 465. A failed or unconfigured send still answers 200 and leaves `sent_at` null. Logs are fixed strings, never the message, IP or an address.

Function secrets (same rules as above): `CONTACT_TO` (where messages go; never in the repo), `SMTP_USER`, `SMTP_PASS`, and optionally `IP_HASH_SALT` (without it the salt is derived from the service role key).

- Deploy or redeploy: `supabase functions deploy contact --no-verify-jwt --project-ref splafkvueovbfavyllfd`.
- Test the deployed function: `npm run test:contact` (sends 5 real `[בדיקה]` messages and deletes them afterwards, which also resets the rate limit; do not run it at the same time as the e2e contact test).

## Database

Migrations live in `supabase/migrations/`. Apply new ones to the live project through the Supabase Management API:

```bash
export SUPABASE_ACCESS_TOKEN=...   # personal access token, never commit it
npm run db:apply                   # records each file in supabase_migrations.schema_migrations
```

Re-running applies nothing. Never edit an applied migration; add a new numbered file.

`tutors.subjects` and `tutors.levels` are limited to the vocabulary in `src/lib/domain.ts` (academic subjects and levels, plus music instruments and levels) by `tutors_subjects_check` and `tutors_levels_check`.

`localities` holds the official Israeli locality list (CBS code, Hebrew name, district, population, lat/lng), generated into `0014_localities_data.sql` by `scripts/build-localities.mjs`. In-person tutors pick a base locality and a 5-50 km travel radius in the profile editor, plus manual extras and exclusions; the `tutors_coverage_compute` trigger stores the result in `tutors.coverage_locality_ids`. The legacy `tutors.regions` column is kept but no longer edited.

Locality data: הלשכה המרכזית לסטטיסטיקה (Israel Central Bureau of Statistics), via data.gov.il. The app credits it as "נתוני יישובים: הלשכה המרכזית לסטטיסטיקה, data.gov.il" in the locality picker.

## Seed demo data

```bash
npm run seed    # 13 approved tutors named "... (דמו)" (9 academic, 4 music) with is_demo=true, lesson types, weekly hours and a base locality + radius (none for the 2 online-only); idempotent, sends no email
```

Scripts that need the service role key read it at runtime from `~/.config/supabase-yedalio/service-role-key`. Set `SUPABASE_SERVICE_ROLE_KEY_FILE` to use another path.

## Make an admin

```bash
node scripts/make-admin.mjs 050-1234567
```

The phone must have signed in once by SMS; the script sets `role = 'admin'` on that login. An `@example.com` test email is created if missing (confirmed, so no email is sent).

## Tests

```bash
npx tsc --noEmit && npx expo lint
npm test                 # unit: filters, slot computation (incl. DST), cancel window, review eligibility, status transitions
npm run test:rls         # live RLS/booking tests (double booking, rules, reveal, reviews, slot parity, public contact, avatars bucket); creates and deletes throwaway users and their avatars
npm run check-secrets    # scans the git index for secrets
bash scripts/check-secrets.sh --self-test
```

Migration `0021_cleanup_stale_test_users.sql` schedules an hourly `pg_cron` job (`cleanup-stale-test-users`) that deletes throwaway test users older than two hours (the same `test-*@example.com` pattern as `npm run cleanup:test-users`). Avatar objects are still removed by that script and test teardown. Stop the job: `select cron.unschedule('cleanup-stale-test-users');`

Screenshots (headless Chrome, 390x844 @2x; `v2-tutor-week` is grown to the full page so the pending strip and the week grid both show) of browse, tutor profile and admin list, plus the v2 shots `v2-tutor-slots`, `v2-booking-confirm`, `v2-tutor-week`, `v2-availability` and `v2-search-date`, `v3-tutor-edit` (the tutor form with photo, contact and the instrument groups, full page) and `v4-browse-music` (browse with מוזיקה selected, music demo cards only). The tutor profile shows a demo photo and contact; avatar images are served from `scripts/assets`. Signed-in sessions, role lookups and every table and RPC response come from local fixtures, so no users are created and nothing is written to the live database:

```bash
node scripts/screenshots.mjs --url http://localhost:3000/ [--out DIR]
```

## E2E tests

```bash
npm run test:e2e         # builds the web export, serves it on http://localhost:8081/, runs Playwright
```

Playwright (`playwright.config.ts`, specs in `tests/e2e/`) drives the system Chrome at `/usr/bin/google-chrome` (no browser download), headless at 390x844, against the static export and the **live** Supabase project. `tests/e2e/serve.mjs` serves `dist/` the way GitHub Pages does (`/mifgash/<route>` is `<route>.html`). It needs the service role key file (see Secrets); the key is read at runtime and never printed.

Global setup creates four throwaway users (`test-e2e-<uuid>@example.com`, no email sent): a student, an approved tutor with a lesson type and weekly hours, a pending music tutor and an admin. Their sessions go straight into the browser's local storage. Global teardown deletes everything they own (bookings, reviews, calendar, tutor rows, avatar objects) and the users, also when tests fail; setup first removes users left over by a killed run (older than two hours). Demo tutors are only read. Auth calls back off and retry on 429.

| Spec | Covers |
| --- | --- |
| `browse` | a. signed-out browse: new hero copy, tutors load. b. filters: levels grouped under לימודים / מוזיקה with "הכל"; לימודים then מוזיקה, the "הצגת N מורים" count equals the cards shown. c. a demo tutor's profile links to `tel:`, `mailto:` and `https://wa.me/` |
| `booking` | d. the student books a slot from the booking sheet. e. the tutor approves it on the dashboard (the reload after approving is made to fail: the screen says the refresh failed, not the update, and retry recovers). f. the student sees it מאושר in השיעורים שלי, cancels it and sees בוטל. Also: a student on the dashboard gets the join CTA |
| `tutor-edit` | g. the tutor uploads a generated JPEG and saves phone and email; the photo shows on the profile and the browse card, the links on the profile. The menu shows placeholder rows (no student items) while the role lookup is held. A failed dashboard load shows a retry and a link to the profile form |
| `music-admin` | h. the pending music tutor adds an instrument and a music level. i. the admin approves that tutor on the admin page |

## Before launch

These need Gilad's approval because they cost money:

- **WhatsApp/SMS reminders** before lessons.
- **In-app card payments:** payment stays outside the app, directly between student and tutor.
- **Receipts** for lessons.
- **Custom SMTP:** configured in the Supabase project (Auth SMTP settings, or the Management API config/auth): Gmail SMTP smtp.gmail.com:465, the sender is the Gmail SMTP account configured in the Auth SMTP settings (the same account as the functions' `SMTP_USER` secret), sender name "מפגש", email rate limit 100/hour. The Gmail app password lives only in the Supabase settings and in ~/.config/mifgash/gmail-app-password on the box, never in the repo. The Hebrew sign-in code templates (magic link, confirmation, invite) show the 6-digit code.
