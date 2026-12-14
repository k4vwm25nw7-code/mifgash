This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Project: Mifgash (מפגש)

Marketplace connecting Israeli students/parents with private tutors. Hebrew-first RTL, mobile-first web PWA served from GitHub Pages at `/mifgash/`. Since v2 each tutor has a calendar (weekly hours, days off, lesson types, booking rules) and students book open slots themselves. Since v6 every login belongs to a family: parents manage every student profile of the family (lessons, reminders), a child login sees only its own profile, and sign-in is a 6-digit email code.

- **Stack:** Expo SDK 58 + expo-router, web + iOS/Android (web: static export, `experiments.baseUrl: "/mifgash"`; native: CNG app `com.mifgash.app`, EAS profiles in `eas.json`), `@supabase/supabase-js` against project `splafkvueovbfavyllfd`. Plain RN components + `StyleSheet`; no UI kit.
- **Layout:** routes in `src/app/` (query params like `tutor?id=`, no dynamic segments); rescheduling and cancel confirmation use bottom sheets on my-bookings and the tutor dashboard (`MoveLessonSheet`, `ConfirmCancelSheet`); `/book` is for new bookings only; the main pages (search, favorites, my lessons, dashboard, availability, profile) live in the `(tabs)` group under a role-aware bottom tab bar (`TabBar.tsx`, destinations from `tabItems()` in `src/lib/nav.ts`), while `tutor`, `t`, `book`, `login`, `family`, `join`, `become-tutor`, `contact` and `admin` open above it in the root stack (groups add no URL segment); UI pieces in `src/components/`, styled only with the tokens in `theme.ts` (colors, gradient, space, radius, fonts/type with Heebo 400/500/700, shadow; the only file with hex colours, import-free so the contrast test can load it) and using `States.tsx` (`LoadingState`, `EmptyState`, `ErrorState`) for loading, empty and load-error UI; saved tutors use `src/lib/favorites.ts` (pure set helpers), `FavoritesProvider` in `src/lib/favoritesContext.tsx` (mounted in `src/app/_layout.tsx` inside `AuthProvider` and `FamilyProvider`, keyed by the selected student profile), and `FavoriteButton`; `src/lib/domain.ts` is the only home for regions/levels/subjects (academic plus music; `tutors_subjects_check` and `tutors_levels_check` restrict both columns to that vocabulary), the payment host allow-list and pure rules, including Israel-time helpers and `computeSlots` (keep it import-free so `node --test` and `test:rls` can load it); `src/lib/format.ts` formats Hebrew dates and times; `src/lib/api.ts` holds every Supabase query; SQL in `supabase/migrations/NNNN_name.sql`.
- **Native code:** native-only code lives in a `*.native.ts(x)` file next to the unchanged web file (web and `tsc` resolve `.ts`, Metro on iOS/Android picks `.native.ts`; both export the same API), or behind `Platform.OS`. Links shared from the app use `usePublicOrigin()`/`publicBase()` (`src/lib/publicUrl.ts`), which on native are the public GitHub Pages URL.
- **Sign-in:** `src/lib/otp.ts` is the only module that sends and verifies sign-in codes (`sendCode`/`verifyCode`, channel `'email'`); the same email still carries a magic link as the fallback. `/login?next=` returns to internal paths only.
- **Family state:** `src/lib/family.tsx` (`FamilyProvider`/`useFamily()`, keyed by user) holds the caller's role, visible student profiles and the selected profile; `StudentSwitcher` renders nothing with one profile.
- **Expo Go limits:** it ignores forced RTL and cannot receive `mifgash://` magic links, so sign-in and RTL need a development build (`eas build --profile development`, or `development-simulator`).
- **Language:** code, comments and commits in English; all UI copy in Hebrew.
- **Time:** every time is Asia/Jerusalem (`Intl`, no date library). Days are `YYYY-MM-DD` strings, times of day are minutes from local midnight. Weekly ranges are 06:00-24:00 on a 15-minute grid, so they never touch the 02:00 clock change. Wrap time ranges shown in Hebrew text in `formatTimeRange` (LTR isolate), or bidi swaps the two times.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
npx expo start --ios        # iOS simulator (Mac) / --android for the emulator
npx expo prebuild --clean --no-install --platform ios|android   # check native config; then rm -rf ios android
npx expo export --platform ios|android --output-dir /tmp/x   # check the native bundle
```

Project scripts (npm, no bun here):

```bash
npm test                 # unit tests (node --test, tests/unit/*.test.ts)
npm run test:rls         # RLS tests against the LIVE project (needs key file + SUPABASE_ACCESS_TOKEN)
npm run test:contact     # the deployed `contact` function (needs key file; sends 5 real [בדיקה] mails, deletes the rows; never in parallel with the e2e contact test)
npm run test:e2e         # build, serve dist on :8081, Playwright (system Chrome, 390x844) against the LIVE project; self-cleaning test-e2e-* users
npm run build:web        # expo export -p web, then dist/index.html -> dist/404.html
npm run db:apply         # apply new supabase/migrations/*.sql via the Management API
npm run seed             # idempotent: 13 approved demo tutors (9 academic, 4 music) with lesson types and weekly hours (no email sent)
npm run check-secrets    # secret scan of the git index; also the pre-push hook
npm run cleanup:test-users  # deletes test-e2e-*/test-<role>-* users left by killed runs (older than 15 min; --dry-run, --min-age-minutes N)
bash scripts/check-secrets.sh --self-test
node scripts/make-admin.mjs <email>
node scripts/screenshots.mjs --url http://localhost:3000/mifgash/   # 25 PNGs (3 v1 names + 5 v2-* + v3-tutor-edit + v4-browse-music + v5-my-bookings + 3 v6-tabs-* + v6-family/-join/-family-dashboard + 3 v7-favorites* + v8-sort-sheet/-reviews/-review-form + states-empty/-loading) to /workspace/apps/mifgash-screens/
node scripts/screenshots.mjs --url http://localhost:3000/mifgash/ --store [--out DIR]   # 5 store-size PNGs each in ios-6.7/ (1290x2796) and android-phone/ (1080x1920)
npm run check:store-assets   # icon 1024 RGB, adaptive layers 1024, splash present
node scripts/build-icon-font.mjs   # subset MifgashIcons.ttf + glyph map in Icon.tsx (needs fonttools/pyftsubset)
node scripts/make-bg-tile.mjs      # regenerate assets/images/bg/w1.webp, the contour tile behind the home list (needs Google Chrome)
```

Run lint and typecheck before declaring any task done.

## Database and RLS rules

- RLS is enabled on **every** table. A new table ships with RLS on, policies, and explicit column grants in the same migration.
- `anon`/`authenticated` get `revoke all` first, then only the columns they need. Never grant update on `profiles.role`, `tutors.status`, `tutors.is_demo` or `tutors.price_ils` (a trigger keeps it equal to the cheapest lesson type).
- Roles and tutor status change only through `admin_set_role` / `admin_set_tutor_status` (security definer, `set search_path = ''`, checks `is_admin()`, execute revoked from `anon`).
- Every `security definer` function sets `search_path = ''` and uses schema-qualified names.
- A tutor's contact (`tutors.phone`, `email`, `whatsapp`, all optional) is **public** on approved profiles, like the rest of the row. Phones are Israeli mobiles stored as `+9725XXXXXXXX` (`normalizeIsraeliPhone` in `domain.ts`); check constraints enforce the phone and email formats.
- The tutor's payment details live in `tutor_private` (`tutor_id`, optional `payment_url`, optional `payment_phone` with Bit/PayBox flags `accepts_bit`/`accepts_paybox` and `accepts_cash`; check `tutor_private_bit_paybox_needs_phone` requires a phone when Bit or PayBox is on; migration 0032), readable only by the tutor, admins, and students with a **confirmed** booking with that tutor. The payment link is optional (`payment_url` nullable since 0031); approval needs at least one `lesson_types` row (`admin_set_tutor_status`). Hourly `pg_cron` job `cleanup-stale-test-users` (migration 0021) deletes stale throwaway test users (same email pattern as `cleanup:test-users`); disable: `select cron.unschedule('cleanup-stale-test-users');`.
- Photos live in the public `avatars` bucket (300 KB, JPEG/PNG/WebP) at exactly `<uid>/avatar.jpg`: the owner with the `tutor` role may select/insert/update/delete only that object, admins may select and delete, anon has no policy (public URL only). `tutors.photo_url` must be that tutor's own public avatar URL plus `?v=<[0-9a-z]+>` (check constraint, project ref hardcoded); it is written only by `uploadAvatar`/`removeAvatar` in `api.ts`. Test cleanup removes each throwaway user's avatar before deleting the user.
- **Families** (migration 0017): `families`, `student_profiles` (name 1-60), `family_members` (one family per login, `role` parent or child; a child has a `student_profile_id`) and `family_invites` (RLS on, no policies, no grants; only the sha256 of the token is stored, 7-day expiry, single use). Every non-tutor login is in exactly one family; `handle_new_user` makes each new login the parent of a family of one with one profile `תלמיד/ה`. A family without members is deleted by `family_members_drop_empty_family`. Invites go only through `create_family_invite`, `peek_family_invite` and `accept_family_invite`; accepting merges the caller's old family (refused if it has another member; profiles without data are dropped; as a child at most one profile may remain).
- **Leaving a family** (migration 0024): `leave_family()` and `remove_family_member(p_user)` (security definer, `auth.uid()` only, execute revoked from `anon`) both call the internal `detach_member` (revoked from everyone). Only a parent may remove another login of its own family (migration 0028; a child gets `42501` and can only leave); both refuse the family's only login with `22023 'only member'` (the UI offers `/delete-account` instead). The detached login becomes the parent of a new family of one: a child takes its linked profile along (`family_id` moves, so bookings, favorites and reminders follow) unless another login is linked to it; everyone else gets a fresh `תלמיד/ה` profile. When the last parent leaves, is removed or deletes its account, the remaining child logins become parents; a family left without a profile gets a `תלמיד/ה` one. Bookings whose `booked_by` no longer shares a family with the booking's profile get `booked_by = null, booked_by_name = ''`; the leaver's unused invites in the old family and every invite for a moved profile are deleted; push tokens stay with the user. A child login sees only itself and the parents (RLS is not widened) and the /family screen shows it no "הסרה" button.
- `my_student_ids()` (parent: every profile of the family; child: its own) and `can_access_student(id)` are the single gate. Per-student tables key on `student_profile_id` with `on delete restrict`, use RLS via `can_access_student`, and add themselves to `student_profile_is_empty` and `merge_student_profile`. Tutors get no access to family tables or `profiles`; they read the snapshots `bookings.student_name` and `bookings.booked_by_name`, written by `create_booking`.
- A booking is for `student_profile_id` (`on delete set null` since 0020 so past lessons survive account deletion); `tutor_id` is also nullable after the other party deletes. `booked_by` (`on delete set null`) is never granted for select. New bookings always set both ids; null never grants access (`can_access_student(null)` is false).
- Bookings are written **only via RPC**: `book_slot`, `set_booking_status`, `reschedule_booking` (security definer, execute revoked from `anon`). `authenticated` has no insert or update grant on `bookings`.
- `delete_my_account()` (0020, redefined in 0024, security definer, no arguments, `auth.uid()` only): cancels upcoming lessons for the caller's tutor row and/or last family login (the family's with `cancel_reason` and an outbox row), promotes the remaining child logins when the last parent goes, anonymizes student-side booking snapshots when the family is removed, blanks `booked_by_name` when other logins remain, then deletes the auth user (cascades profile, favorites, push tokens, tutor data; reviews stay with `student_profile_id` and `student_id` nulled and `student_first_name` reset to 'תלמיד/ה'). Tutor avatars are removed in the client before the RPC. `bookings.tutor_id` and `student_profile_id` are nullable (`on delete set null`) so the other side keeps its (cancelled/anonymized) lesson; trigger `bookings_drop_orphan` removes a booking once both are null. The FKs of `bookings` (`tutor_id`, `student_profile_id`, `booked_by`, `lesson_type_id`) and `reviews` (`tutor_id`, `student_profile_id`, `student_id`) are `deferrable initially deferred` (migration 0029), so one statement may delete both parties. SQL checks: `scripts/delete-account-check.sql`, `scripts/cleanup-fk-check.sql` (rollback-only, headers explain).
- Status moves `pending -> confirmed | declined | cancelled` and `confirmed -> cancelled` (trigger `bookings_guard`). Only the booking's tutor or an admin confirms or declines; they can always cancel. Any login that can access the booking's student profile cancels or reschedules only while `now() < starts_at - bookings.cancel_window_hours` (copied from the tutor by `bookings_guard` when the booking is created or rescheduled, so students see it even when the tutor is unlisted; the UI reads it from the booking, never from the joined tutor).
- `bookings_no_overlap` (btree_gist exclusion on `tutor_id` and `blocked = [starts_at, ends_at + buffer)`, for pending and confirmed rows) makes double booking impossible. `create_booking` locks the tutor row (`for no key update`) before its free-slot check, so concurrent losers get `slot not available` (22023), never a deadlock; the constraint (`23P01`) is the backstop.
- Lock order is always tutor row, then lesson type row, then booking rows. `delete_my_account` locks the tutor row (if any), then the family row, then student profiles, then bookings; `reschedule_booking` locks the tutor before the booking; the statement trigger `lesson_types_lock_tutor` locks the caller's tutor row before any lesson type write. Any new code path that locks more than one of these follows the same order; `accept_family_invite` locks families (by id), then the invite, then student profiles, then bookings, and never tutors or lesson types; `detach_member` locks the old family, re-reads the memberships (`40001` if they changed), deletes invites, then locks student profiles, then bookings, and never tutors or lesson types; `test:rls` races booking and rescheduling against lesson type edits and deletes.
- Calendar and booking-settings writes need ownership **and** the current `tutor` role (`is_tutor()`), so a demoted tutor is read-only. A lesson type used by an upcoming pending/confirmed booking cannot be deleted (edit it in place); the seed updates demo lesson types in place to keep their ids.
- Lesson reminders go to the tutor, every parent of the booking's family and the child logins of its student profile, never a sibling's login (`recipientsFor` in `reminders.ts`).
- Push tokens live in `push_tokens` (token, user_id, platform): users select and delete only their own rows; there is no insert or update grant, so the only write path is `register_push_token` (security definer, execute revoked from `anon`), which upserts and reassigns the token to the caller. `lesson_reminders_sent` has RLS on, no policies and no grants (service_role only, used by the deployed `send-lesson-reminders` Edge Function (scheduled every 30 minutes by migration 0016), whose `index.ts` is excluded from `tsc` and eslint; its pure `reminders.ts` stays import-free for `node --test`).
- **New-tutor email alerts** (migration 0030): `tutor_alerts` per login (typed filter columns mirroring browse, cap 5, `active`, `unsubscribe_token` not granted to clients), `tutor_alert_matches` / `tutor_alerts_enqueue_for_tutor`, trigger on `tutors` when `status` becomes `approved`, outbox `tutor_alert_emails` (PK `(alert_id, tutor_id, channel)`, service_role only). Extended `send-tutor-notices` sends RTL mail with `List-Unsubscribe` headers on alert emails; `unsubscribe-tutor-alert` (`--no-verify-jwt`) GET redirects to `/unsubscribe` in the app, POST sets `active = false` by token. SQL check: `scripts/tutor-alerts-check.sql`.
- **New-booking tutor email** (migration 0039): on every booking insert with `tutor_id` set and status `pending` or `confirmed`, trigger `bookings_enqueue_tutor_email` queues one row in `tutor_booking_emails` (PK `(booking_id, channel)` → bookings `on delete cascade`, `created_at`, `claimed_at`, `sent_at`; RLS on, no grants: service_role only). `send-tutor-notices` claims `channel = 'email'` rows after tutor alerts, emails via `buildNewBookingEmail` in `notices.ts` (pending vs confirmed subject; dashboard link), skips stale rows with `sent_at` (not pending/confirmed, lesson started, or undeliverable address), retries on SMTP failure by clearing `claimed_at`.
- **Tutor approval email** (migration 0037): on first transition to `approved`, `tutors_enqueue_alert_emails` also calls `tutor_approval_enqueue` (`INSERT ON CONFLICT DO NOTHING`; skips `is_demo` only). Outbox `tutor_approval_emails` (PK `(tutor_id, channel)` → tutors `on delete cascade`, `created_at`, `claimed_at`, `sent_at`; RLS on, no grants: service_role only). Re-approval after rejection does not enqueue a second row if the PK remains. `send-tutor-notices` claims `channel = 'email'` rows, emails the tutor login via `buildTutorApprovedEmail` in `notices.ts` (subject `הפרופיל שלך במפגש אושר`, link to `PUBLIC_APP_BASE/`, no payment copy). SQL check: `scripts/tutor-approval-check.sql`.
- **Admin new-tutor notice** (migration 0038): `admin_tutor_notice_emails` (PK `(tutor_id, channel)`, service_role only) is queued on tutor insert (skips `is_demo` / `is_test`); `send-tutor-notices` emails `CONTACT_TO` and retries on SMTP failure by releasing the claim. SQL check: `scripts/admin-tutor-notice-check.sql`.
- **Family booking notice** (migration 0040): when a tutor or admin confirms, declines or cancels via `set_booking_status`, one row in `family_booking_emails` (`booking_id`, `kind` one of `confirmed` / `declined` / `tutor_cancelled`, `channel` default `'email'`, PK `(booking_id, kind, channel)` → bookings `on delete cascade`, `created_at`, `claimed_at`, `sent_at`; RLS on, no grants: service_role only). Student-side cancels and `reschedule_booking` (internal `_set_booking_status` with `p_queue_notice` false) queue nothing. `send-tutor-notices` claims rows at the end of each run, emails every parent and the child login linked to the booking profile (`familyRecipientIds` in `notices.ts`), skips stale rows, and retries on SMTP failure by clearing `claimed_at`. Hebrew copy from `buildFamilyBookingEmail` in `notices.ts` (link to `PUBLIC_APP_BASE/my-bookings`).
- **Tutor cancel notice** (migrations 0024, 0026): `bookings.cancel_reason` (`null`, `'student_account_deleted'` from `delete_my_account`, or `'student_cancelled'` when a student/parent cancels via `set_booking_status`; granted for select). Tutor or admin cancel leaves `cancel_reason` null. `BookingCard` shows the reason. Upcoming lessons with a tutor (`starts_at > now()`, `tutor_id is not null`) queue one row in `tutor_cancel_emails` (`booking_id`, `channel` default `'email'` check `channel in ('email')`, PK `(booking_id, channel)` → bookings `on delete cascade`, `created_at`, `claimed_at`, `sent_at`; RLS on, no policies, no grants: service_role only). `reschedule_booking` cancels through internal `_set_booking_status(..., false)` (revoked from clients) and neither sets `cancel_reason` nor queues. The Edge Function `send-tutor-notices` (pg_cron every 10 minutes, same `x-cron-secret` pattern as 0016) claims only `channel = 'email'` rows (`claimed_at is null`), reads `cancel_reason` from the booking, emails the tutor's login address via Gmail SMTP on port 465 (`npm:nodemailer`, function-side only, not an app dependency), sets `sent_at` keyed by `booking_id` + `channel`, and never retries. Hebrew copy names the student on `student_cancelled` (`bookings.student_name`), not on account deletion. It sends nothing unless `NOTICE_EMAIL_ENABLED=true`, and skips empty and `@example.com` addresses (`deliverable` in the import-free `notices.ts`). Secrets (`CRON_SECRET`, `NOTICE_EMAIL_ENABLED`, `SMTP_USER`, `SMTP_PASS`) are Supabase function secrets, never in the repo. Disable: `select cron.unschedule('send-tutor-notices');`. SQL checks: `scripts/family-leave-check.sql`, `scripts/cancel-notices-check.sql` (rollback-only, headers explain).
- **Contact form** (migrations 0027, 0041): `contact_messages` (`category` one of the 4 `CONTACT_CATEGORIES`, `message` 10-2000 chars, optional `reply_email`, `user_id` `on delete set null`, salted `ip_hash`, `sent_at`, `claimed_at`, `attempts`) has RLS on, no policies, everything revoked from `anon`/`authenticated` (service_role only). It is written only by the `contact` Edge Function (deployed `--no-verify-jwt`): CORS for the GitHub Pages origin and `http://localhost:*` (no Origin = native), 8 KB body limit, honeypot `website` (200, nothing saved), `elapsedMs < 3000` → `too_fast`, 5 messages an hour per `ip_hash` → 429, then insert and one plain-text mail to the `CONTACT_TO` secret (sent from `SMTP_USER`, `replyTo` only when a reply email was given); a failed send answers 200 `{ delivered: false }` with `sent_at` null and `send-tutor-notices` retries (up to 8 attempts, 7 days). Logs are fixed strings, never the body, IP, hash or an address. `src/lib/contact.ts` (import-free) holds the rules; `supabase/functions/contact/contact.ts` is an exact copy (unit test). The target address never appears in the repo or the bundle. Secrets: `CONTACT_TO`, `SMTP_USER`, `SMTP_PASS`, optional `IP_HASH_SALT`.
- `free_slots_at` is the only server slot generator (service_role only; RPCs pass `now()`); `computeSlots` in `domain.ts` must stay identical. Change both together; the parity tests in `test:rls` catch drift.
- `tutor_busy` returns blocked ranges only, never who booked. `reviews` are per `student_profile_id` (one per profile and tutor via `upsert_review`; legacy insert still backfills the profile, with self-review blocked on that path). `student_profile_id` is `on delete set null` so deleting profiles anonymizes the review (`reviews_anonymize_on_profile_drop` sets `student_first_name` to 'תלמיד/ה'). Anon reads `id, tutor_id, rating, body, created_at, updated_at, student_first_name` on approved tutors only; `student_id` and `student_profile_id` are never granted for select. Students list their family's reviews through `my_reviews()`; `my_reviewed_tutors()` stays for older clients. Only admins may delete (`reviews_delete_admin`). Public search aggregates come from `tutor_stats()`.
- `favorites` (`student_profile_id`, `tutor_id`, `created_at`): per-student table keyed on `student_profile_id`; RLS via `can_access_student` (`favorites_select_accessible` / `_insert_accessible` / `_delete_accessible`); `anon` has no grants and there is no update grant. Insert requires an approved tutor. Rows of tutors later unlisted stay but the app filters them out on read (`tutors!inner` + status filter). Included in `student_profile_is_empty` and `merge_student_profile`. The FK to `student_profiles` uses `on delete cascade` (not restrict): a restrict FK would break empty-family cleanup, and `student_profile_is_empty` already keeps profiles that hold favorites from being dropped on merge.
- Never edit an applied migration; add a new numbered file and run `npm run db:apply`. Every policy change needs a matching case in `tests/rls/rls.test.mjs`.

## Secrets

- Only the Supabase URL and the **anon** key may appear in the repo (`src/lib/config.ts`).
- The service role key, db password and `SUPABASE_ACCESS_TOKEN` live outside the repo (`~/.config/supabase-yedalio/`, env). Never print, log, echo or commit them; scripts read them at runtime and pass the token to curl without putting it in argv.
- `npm install` sets `core.hooksPath=.githooks`, so `scripts/check-secrets.sh` runs before every push. Do not bypass it.
- Test users are throwaway (`test-*@example.com`) and must be deleted in `after()`/`finally`, even on failure. Tests never touch demo tutors (the suite asserts their rows are unchanged); only the seed writes them. Screenshots create no users: their signed-in sessions, role lookups, tables and `rpc/*` calls all come from local fixtures (browser auth calls are blocked), so the runner writes nothing to the live database. Use admin `createUser({ email_confirm: true })` and `generateLink` + `verifyOtp` so no email is sent.

## Conventions

- No new dependency without a stated reason; install with `npx expo install`.
- No speculative features, unused code or commented-out code.
- Static rendering runs in Node: no `window`/`localStorage` during render; fetch data in effects. The first client render must match the static HTML (query params are not known at build time).
- Small focused commits on a feature branch. Do not push or merge; the coordinator does.

## Definition of done

All of these pass, and their output is reported:

```bash
npx tsc --noEmit && npx expo lint && npm test
npm run test:rls
npx expo export -p web           # or npm run build:web
npx expo-doctor
npx expo prebuild --clean --no-install --platform ios && npx expo prebuild --clean --no-install --platform android && rm -rf ios android
npx expo export --platform ios --output-dir /tmp/x-ios && npx expo export --platform android --output-dir /tmp/x-android
npm run check-secrets && bash scripts/check-secrets.sh --self-test
```

Plus, when relevant: migrations applied with `npm run db:apply` (a second run applies nothing), seed re-run, and screenshots regenerated.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
