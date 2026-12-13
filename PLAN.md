# Family leave/remove, delete-screen detail, tutor cancel notice (plan)

## 1. Goal / non-goals
**Goal:** (1) A login can leave its family and a parent can remove another login, after confirmation; it lands in a family of its own. (2) `/delete-account` names the profiles and counts the lessons it will remove, or says the family stays. (3) When a family deletion cancels a tutor's future lesson, the tutor sees why on the lesson card, and gets an email through free Gmail SMTP.
**Non-goals:** a roles hierarchy, reviews/sorting, paid services, tutor notices for other events, notices to students.

## 2. Acceptance criteria
1. [ ] `leave_family()` and `remove_family_member(p_user uuid)` (security definer, `search_path=''`, `auth.uid()` only, execute revoked from `public, anon`, granted to `authenticated`). Both fail with `22023 'only member'` when the target is the only login of the family.
2. [ ] Any member (parent or child login) can remove another login, but only one in its own family (Gilad decision: every user). The RPC checks family membership only, no role check. The /family UI offers removal on each other login row that the caller can see under RLS; if a child cannot list other logins, do not widen RLS, just document it.
3. [ ] The leaver/removed user becomes `parent` of a new family. A child keeps its linked profile (moved with `family_id`, so bookings, favorites and reminders go with it) unless another login is linked to that profile. Everyone else gets a fresh `תלמיד/ה` profile. After the move it has no access to the old family or its profiles.
4. [ ] When the last parent leaves, is removed or deletes the account, the remaining child logins become parents. If the old family is left with no profile, it gets a `תלמיד/ה` profile.
5. [ ] Bookings whose `booked_by` no longer shares a family with the booking's profile get `booked_by = null, booked_by_name = ''`. Unused invites created by the leaver in the old family are deleted, and so are invites for a moved profile. Push tokens are unchanged (per user).
6. [ ] `/family`: "יציאה מהמשפחה" for every login, and "הסרה" on other logins rows. Both use `finalConfirm`. If the user is the only login, show "אפשר למחוק את החשבון" with a link to `/delete-account` and no leave button. After success, refresh `useFamily`.
7. [ ] `/delete-account`, last login (`solo_family`): list each profile by name, plus "N שיעורים עתידיים יבוטלו" (RLS-readable head count). Shared family or child: "המשפחה נשארת; שום דבר של המשפחה לא נמחק".
8. [ ] `bookings.cancel_reason text null check (cancel_reason in ('student_account_deleted'))`, granted for select. `delete_my_account` sets it on the lessons it cancels for the family. `BookingCard` shows "בוטל: התלמיד/ה מחק/ה את החשבון".
9. [ ] Outbox `tutor_cancel_emails` is filled in the same transaction. Edge Function `send-tutor-notices` sends one email per row through Gmail SMTP on port 465, and only when it is enabled.
10. [ ] Every check in §6 passes. `db:apply` run twice applies nothing the second time.

## 3. Design decisions
- **Child profile:** follows a leaving or removed child, so bookings stay attached to the student. It stays put if another child login also uses it, because that login would otherwise lose it.
- **Last-parent rule:** promote the remaining child logins to parent, so no profile becomes unreachable. Refusing would leave a stuck parent with no exit except deletion.
- **New-family shape:** parent of a family of one with one profile (moved or a fresh `תלמיד/ה`), the same shape `handle_new_user` creates, so all existing code paths keep working.
- **Removal rights:** any member of the same family may remove another login (Gilad decided this explicitly); no role hierarchy.
- **Notice storage:** a `cancel_reason` column on `bookings` rather than a new table. The booking RLS already limits reads to the tutor and the family, and the column holds no identity.
- **Email path:** feasible. Supabase Edge blocks outbound ports 25 and 587 but not 465 (implicit TLS). The function imports `npm:nodemailer` (function-side only, like `npm:@supabase/supabase-js`; no app dependency). A pg_cron job runs it every 10 minutes, following the 0016 pattern.
- **Locking:** `detach_member` (internal, revoked) locks the old family `for update`, then re-reads the membership (`40001` if it changed), then member profiles, then bookings. It never locks tutors or lesson types. `delete_my_account` keeps its order: tutor, family, profiles, bookings.

## 4. Files
- `supabase/migrations/0024_family_leave.sql` (new). Nothing references the number, so it can be renamed freely. Contents: `detach_member`, `leave_family`, `remove_family_member`, `delete_my_account` redefined (promotion, `cancel_reason`, outbox insert), the `cancel_reason` column + grant, table `tutor_cancel_emails` (`booking_id` pk → bookings `on delete cascade`, `created_at`, `claimed_at`, `sent_at`; RLS on, no policies, `revoke all`), and the cron job `send-tutor-notices`.
- `supabase/functions/send-tutor-notices/index.ts` (new; excluded from tsc/eslint by the existing glob). Claims rows with `update … set claimed_at=now() where claimed_at is null returning`, loads booking, tutor and lesson type, gets the address via `auth.admin.getUserById`, sends. A failed send is not retried (same as reminders).
- `supabase/functions/send-tutor-notices/notices.ts` (new, import-free): `buildCancelEmail({tutorName, startsAt, lessonName})` → `{subject, text}` in Hebrew with Israel time, and `deliverable(email)`, which rejects `@example.com` and empty addresses.
- `src/lib/api.ts`: `leaveFamily`, `removeFamilyMember`, `countUpcomingLessons(profileIds)`, `cancel_reason` in `Booking`/`BOOKING_COLUMNS`. `src/lib/domain.ts`: pure `canLeaveFamily(members)` / `canRemoveMember(me, target, members)`.
- `src/app/family.tsx`, `src/app/delete-account.tsx`, `src/components/BookingCard.tsx`, `AGENTS.md` (family rules, lock order, outbox), `README.md` (function deploy and secrets).
- Function env (set by the coordinator with `supabase secrets set`, never in the repo): `CRON_SECRET` (existing), `NOTICE_EMAIL_ENABLED=true`, `SMTP_USER` (the Gmail SMTP account configured in the function secrets), `SMTP_PASS` (Gmail app password). `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically. Deploy with `--no-verify-jwt`.

## 5. Tests
- **RLS** (`tests/rls/rls.test.mjs`, new `describe('family leave')`):
  - After a parent leaves or is removed, it sees none of the old family's profiles, members or bookings, and has its own family and profile. The remaining members still see everything.
  - The sole-member guard holds for leave and remove.
  - A child cannot remove; a parent cannot remove a login of another family; anon cannot execute either RPC.
  - A removed child keeps its profile, bookings and favorites, and the parents lose them.
  - A shared-profile child leaves with a fresh profile.
  - Last parent leaves → the child is promoted. The old family keeps at least one profile.
  - `booked_by_name` is cleared. Old invites by the leaver are gone; other invites and favorites are untouched.
  - Concurrent `leave_family` by the last two logins: exactly one succeeds.
  - `delete_my_account` sets `cancel_reason` and an outbox row, and promotes children. Anon and authenticated cannot read the outbox.
- **Unit:** `tests/unit/familyLeave.test.ts` (domain guards) and `tests/unit/notices.test.ts` (subject/body, Jerusalem time, LTR-isolated time, no student name, `deliverable`).
- **E2E:** `tests/e2e/family.spec.mjs` gets "d. a child leaves" and "e. a parent removes a parent". `delete-account.spec.mjs` gets "the last login sees its profile names and the lesson count".
- **Mail without strangers (the coordinator, not you, deploys the function, sets secrets and smoke-tests):** sending is off unless `NOTICE_EMAIL_ENABLED=true`, and `example.com` recipients are skipped. The coordinator smoke-tests with a tutor whose login is a `+notice` alias of an inbox the coordinator reads.

## 6. Verify
`npx tsc --noEmit && npx expo lint && npm test && npm run db:apply && npm run db:apply && npm run test:rls && npm run test:e2e && npx expo export -p web && npx expo-doctor && npx expo prebuild --clean --no-install --platform ios && npx expo prebuild --clean --no-install --platform android && rm -rf ios android && npx expo export --platform ios --output-dir /tmp/x-ios && npx expo export --platform android --output-dir /tmp/x-android && npm run check-secrets && bash scripts/check-secrets.sh --self-test`

## 7. Risks
- Promoting a child lets it see its siblings' profiles. This is accepted as the price of keeping every profile reachable; Gilad may prefer to refuse instead.
- `book_slot` does not lock the profile. A booking committed during a move keeps a stale `booked_by_name` (cosmetic only; access follows the profile).
- Gmail allows about 500 emails a day and app passwords can be revoked. A failed send is dropped, but the card reason always shows (criterion 8).
- The reviews/sorting worker may also take number 0024 or redefine `delete_my_account`. Rebase onto the latest body before applying.

## 8. Coordinator rules for the writer (do not skip)
- Do NOT run db:apply, test:rls, test:e2e or anything that writes to the live database, and do not read any secret files. Verify SQL by writing a rollback-only scripts/family-leave-check.sql (pattern of scripts/delete-account-check.sql, same header comment); the coordinator runs it and applies the migration. Run only: tsc, expo lint, npm test, npm run build:web, check-secrets.
- Write the RLS tests and E2E tests anyway (the coordinator runs them after applying the migration); e2e test users are named test-e2e-<uuid>@example.com and deleted in after()/finally.
- Migration must be additive and idempotent where possible; keep number 0024.
- Commit in small commits on the current branch; do not push.
