# PLAN-family: family accounts + 6-digit email OTP

## 1. Goal and non-goals
**Goal:** each login belongs to one family. Parents manage every child's student profile (lessons, reminders, favorites), and a child login sees only its own profile. RLS and RPCs enforce this. Sign-in becomes a 6-digit email code.

**Non-goals:**
- SMS/WhatsApp providers, Google sign-in, the favorites table (T-20), paid services.
- Bottom tabs and route moves.
- Leaving a family, removing members, deleting student profiles.
- Deep links into the native app for invites (the invite link opens the web app).
- Any message sent by the app.

**Decisions:**
- **One family per login.** `family_members.user_id` is the primary key.
- **Everyone starts as a parent.** Every login, old and new, starts as PARENT of a family of one with one student profile named `תלמיד/ה`. A self-managing adult books for themself and can invite later. New sign-ups get this from `handle_new_user`.
- **How bookings link.** `student_profile_id` is who the lesson is for. `booked_by` is the login that booked: renamed from `student_id`, nullable, `on delete set null`. A parent deleting their account never deletes a child's lessons.
- **How tutors see names.** Tutors read snapshots on the booking (`student_name`, `booked_by_name`), written by `create_booking`. No tutor access to family tables or `profiles` is added. Renames are not copied into old bookings.
- **Merge rule** (accepting while already in a family G):
  - Refused if G has any other member.
  - "Empty" profiles are dropped (`student_profile_is_empty`: no bookings; per-student tables add their own check).
  - **As PARENT:** every remaining profile of G moves into the new family.
  - **As CHILD:** refused if G still has more than one profile ("a parent of other children cannot join as a child"). The remaining profile, if any, is merged into the invited profile (bookings repointed). For a new-profile invite it is moved in and renamed.
  - G is then deleted. Nothing with data is ever deleted.

## 2. Data model (migration `0017_families.sql`, one file)

### Tables
Each new table has RLS on, `revoke all ... from anon, authenticated`, then explicit grants.

- **`families`** `(id uuid pk default gen_random_uuid(), created_at)`
  - Grant select (id, created_at) to authenticated.
  - Policy select: `id = public.my_family_id()`.
- **`student_profiles`** `(id uuid pk, family_id uuid not null → families on delete cascade, name text not null check 1..60 chars, created_at)`, index on family_id.
  - Grants: select (id, family_id, name, created_at); insert (family_id, name); update (name).
  - Policies: select `public.can_access_student(id)`; insert/update `public.is_parent_of(family_id)` (with check too).
- **`family_members`** `(user_id uuid pk → profiles on delete cascade, family_id → families on delete cascade, role text check in ('parent','child'), student_profile_id uuid null → student_profiles on delete restrict, name text not null default '' check <= 60, created_at, check ((role='child') = (student_profile_id is not null)))`, index on family_id.
  - Grants: select (user_id, family_id, role, student_profile_id, name, created_at); update (name). No insert/delete grant.
  - Policy select: own row, or the caller is a parent of that family, or the row is a parent in the caller's family. A child sees itself and the parents, never a sibling login.
  - Policy update: own row only.
- **`family_invites`** `(id uuid pk, family_id → families cascade, token_hash bytea unique not null (sha256), kind text check in ('parent','child'), student_profile_id uuid null → student_profiles cascade, new_student_name text null, inviter_becomes_child boolean default false, created_by uuid → profiles on delete set null, expires_at timestamptz not null default now()+'7 days', used_at, used_by)`.
  - RLS on, no policies, no grants: RPC only. The plain token is never stored.
- **`bookings`** changes:
  - Rename `student_id` → `booked_by`; drop not null; FK becomes `on delete set null`.
  - Add `student_profile_id uuid not null → student_profiles on delete cascade` (indexed), `student_name text not null default ''`, `booked_by_name text not null default ''`.
  - Grant select (student_profile_id, student_name, booked_by_name) to authenticated. `booked_by` is not granted: re-run the full bookings select grant without it.
- **Trigger `family_members_drop_empty_family`** (after delete, security definer): deletes the family when it has no members left. That cascades its profiles and their bookings, as deleting a user did before.

### Helpers
All are security definer, `set search_path = ''`, stable, schema-qualified. Execute is revoked from public/anon and granted to authenticated so policies can call them.
- `my_family_id() returns uuid`; `is_parent_of(p_family uuid) returns boolean`.
- `my_student_ids() returns setof uuid`: parent → all profiles of the family; child → its own profile; otherwise none.
- `can_access_student(p_student uuid) returns boolean` = `p_student in (select public.my_student_ids())`. This is the single gate for every per-student table.
- `student_profile_is_empty(p uuid)` and `merge_student_profile(p_from, p_into)`: internal, no grants. These are the two places a future per-student table (favorites) must be added.

### RPCs
All are security definer with `search_path = ''`; execute revoked from public/anon and granted to authenticated.

- **`book_slot(p_lesson_type, p_starts_at, p_note default '', p_student uuid default null)`** replaces the 3-arg version (drop + create).
  - Caller role must be `student`.
  - `p_student` null → a child books for its own profile; a parent books for the family's only profile, else error `choose a student` (22023).
  - Requires `can_access_student(p_student)`, else `student not found` (P0002, same as a nonexistent id).
  - Calls `create_booking(p_student_profile, p_booked_by, ...)`. It snapshots `student_profiles.name`, and sets `booked_by_name` when the booker is a parent whose member name is non-empty and differs from the profile name.
  - The own-tutor check uses `booked_by`. Lock order unchanged (tutor, lesson type, booking).
- **`set_booking_status`:** the student branch becomes `can_access_student(v_booking.student_profile_id)`. A sibling gets `booking not found`.
- **`reschedule_booking`:** keeps tutor-first locking and passes the old booking's `student_profile_id` and `booked_by` to `create_booking`.
- **Policies replaced:**
  - `bookings_select_party_or_admin` → `can_access_student(student_profile_id) or tutor_id = uid or is_admin()`.
  - `tutor_private_select` and `reviews_insert_after_lesson` use `can_access_student(b.student_profile_id)` instead of `b.student_id = uid`. Reviews stay one per login and tutor.
- **`create_family_invite(p_kind text, p_student uuid default null, p_new_student_name text default null, p_inviter_is_child boolean default false) returns text`**
  - The caller must be a member.
  - `child`: the caller is a parent; exactly one of `p_student` (in the caller's family) or `p_new_student_name`.
  - `parent`: any member may invite. `p_inviter_is_child` is allowed only for a parent caller and needs `p_student` = the profile that becomes theirs.
  - Token = base64url of 32 bytes from `extensions.gen_random_bytes`. Stores `extensions.digest(token,'sha256')` and returns the token once.
- **`peek_family_invite(p_token text) returns table(kind, student_name, inviter_name, expires_at, status)`** for the join screen. It reveals nothing beyond that invite.
- **`accept_family_invite(p_token text, p_name text) returns uuid`**
  - Locks the two family rows in id order, then the invite (`for update`).
  - Errors: `invite not found` (P0002); `invite expired`, `invite already used`, `already a member` (22023); merge refusals (42501, distinct messages).
  - Applies the merge rule, inserts the member with `name = p_name`, applies `inviter_becomes_child`, sets `used_at`/`used_by`.
  - Documented lock order: families (by id) → invite → profiles → bookings. It never locks tutors or lesson types.

### Data migration
Same file, before the new columns become NOT NULL:
1. For each profile with role <> 'tutor' or with a booking, create a family, a parent member (name = `full_name`) and one profile named `תלמיד/ה` (or `full_name` if set).
2. Set every booking's `student_profile_id` to its booker's profile and `student_name` to that name.
3. Then `student_profile_id set not null`.
4. Assert the booking count is the same before and after inside the migration (`raise exception` on mismatch).

`handle_new_user` is replaced so it also creates the family of one.

## 3. Acceptance criteria
1. **Migration:** `npm run db:apply` applies 0017, and a second run applies nothing. Every existing booking has a non-null `student_profile_id`, the booking count is unchanged, and every non-tutor profile has exactly one membership (SQL check in test:rls).
2. **test:rls schema:**
   - RLS is enabled on families, student_profiles, family_members, family_invites.
   - family_invites has no table grants to anon/authenticated.
   - `bookings.booked_by` is not selectable by authenticated.
   - All new definer functions have `search_path=''` and no anon execute.
3. **test:rls parent:** sees profiles A and B and both children's bookings; books for A and B; cancels and reschedules A's booking.
4. **test:rls child A:**
   - Sees only profile A, its own member row and the parents (no child B member row).
   - Sees only A's bookings.
   - `book_slot` with B's id → P0002.
   - `set_booking_status` / `reschedule_booking` on B's booking → `booking not found`.
   - Cannot read `tutor_private` of a tutor that only B has a confirmed booking with.
   - `can_access_student(B)` = false; cannot update B's name; cannot create a child invite.
5. **test:rls outsider and anon:** zero rows from all four family tables and from the family's bookings; anon gets errors from every new RPC.
6. **test:rls tutor:** sees `student_name` and `booked_by_name` on its bookings, and zero rows from student_profiles, family_members and families.
7. **test:rls invites:**
   - Accept works for a child to an existing profile, a child to a new profile, and a parent.
   - The stored hash equals sha256(token) and differs from the token.
   - Expired (admin sets `expires_at` in the past) → `invite expired`.
   - A second accept of a used token → `invite already used`.
   - A random token → not found.
8. **test:rls merge:**
   - A joiner with a booking accepts a child invite for an existing profile → the same booking id now has that `student_profile_id`, and the joiner's old family is gone.
   - A parent with two non-empty profiles accepting a child invite is refused, and nothing changes.
   - A member of a multi-member family is refused.
   - Child-first: user K with a booking invites a parent with `p_inviter_is_child`. After the accept, K is `child` of that profile and the parent sees K's booking.
9. **test:rls `after()`:** no family_members, student_profiles or bookings left for test users; no memberless family created by the run; demo tutors unchanged.
10. **`npm test` reminders:** a booking's recipients are its tutor, all parents of the family and the child logins of that profile, never a sibling's login; Hebrew text per recipient.
11. **E2E (`--workers=1`):**
    - (a) Parent adds child "נועה" and invites a child. A second login opens the copied link on /join, accepts, and sees /family as a child.
    - (b) Child-first: a student with a booked lesson invites a parent as "I'm the student". The parent accepts, and the parent's /my-bookings shows the lesson with the switcher.
    - (c) Child A's /my-bookings shows only A's lesson, no switcher, and the sibling's lesson is absent.
    - (d) OTP: on /login, enter an email (the `/auth/v1/otp` request is fulfilled locally, so no email is sent), type the code from admin `generateLink` (`properties.email_otp`), and land signed in.
12. **Tutor view:** the /dashboard card shows "שיעור עם <child>" and "דרך <parent>". E2E (a) or (b) asserts it, plus screenshot v6-family-dashboard.
13. All Definition-of-done commands pass (section 6).

## 4. Files

**Database**
- `supabase/migrations/0017_families.sql`: everything in section 2.

**Sign-in**
- `src/lib/otp.ts` (new):
  - `type Channel = 'email'`.
  - `sendCode(channel, to)` → `signInWithOtp({ email, options: { emailRedirectTo } })`.
  - `verifyCode(channel, to, code)` → `verifyOtp({ email, token, type: 'email' })`.
  - Adding SMS later = add `'sms'` and the `{ phone }` / `type: 'sms'` branch.
  - `sendMagicLink` is removed from api.ts.
- `src/app/login.tsx`: two steps (email, then a 6-digit code field with `autoComplete="one-time-code"`, numeric, resend after 60 s, change email). Honours `next` (internal paths only) after sign-in. The magic-link callback stays unchanged as the fallback.
- `src/components/SignInPrompt.tsx`: optional `next` prop; the hint text mentions a code.

**App data and family state**
- `src/lib/api.ts`:
  - Booking type gains `student_profile_id`, `student_name`, `booked_by_name` and drops `student_id`.
  - `listBookings({ studentProfileId })`; `bookSlot(..., studentProfileId?)`.
  - Family calls: `getMyFamily()`, `addStudent`, `renameStudent`, `setMyName`, `createInvite`, `peekInvite`, `acceptInvite`.
- `src/lib/family.tsx` (new): `FamilyProvider`/`useFamily()` (role, visible profiles, selected profile id, refresh), keyed by user. Mounted in `src/app/_layout.tsx` (one line).
- `src/components/StudentSwitcher.tsx` (new): chips of the visible profiles; renders nothing when there is one profile.

**Screens**
- `src/app/my-bookings.tsx`: switcher plus the bookings of the selected profile.
- `src/app/book.tsx`: "for whom" switcher; passes the profile.
- `src/components/BookingCard.tsx`: tutor view line "שיעור עם X · דרך Y".
- `src/lib/domain.ts`: month stats count distinct `student_profile_id`.
- `src/app/family.tsx` (new):
  - My name, and profiles (add/rename, parent only), and the member list.
  - Invite buttons. Parent: invite a parent, or invite a child for a profile or a new name. Child: invite a parent. Solo parent: "invite my parent, I'm the student".
  - Share via `shareLink`/`copyText` with `usePublicOrigin()` + `publicBase()`; a note that links last 7 days.
- `src/app/join.tsx` (new): reads `?token=`. Signed out → SignInPrompt with `next`. Shows the preview via peek, a name field and an accept button, with Hebrew errors for expired, used and refused.
- `src/components/NavMenu.tsx`: "המשפחה" item.

**Reminders**
- `supabase/functions/send-lesson-reminders/reminders.ts`: `ReminderBooking` gains `student_profile_id`, `family_id`, `student_name`. `buildMessages(due, members, tokensByUser)` uses a pure `recipientsFor`.
- `index.ts`: selects the new columns plus `student_profiles(family_id)`, and loads `family_members` of those families.

**Scripts and docs**
- `scripts/screenshots.mjs`: fixtures for the new columns, family tables and RPCs; adds v6-family, v6-join, v6-family-dashboard.
- `tests/e2e/lib.mjs` `deleteUsers`: uses `booked_by` instead of `student_id`.
- `AGENTS.md`:
  - The family model.
  - The `can_access_student`/`my_student_ids` rule: "per-student tables key on `student_profile_id` with `on delete restrict`, use RLS via `can_access_student`, and add themselves to `student_profile_is_empty` and `merge_student_profile`".
  - The new lock order, otp.ts as the only auth-code module, and the new screenshot count.

## 5. Tests
- **`tests/rls/rls.test.mjs`:**
  - Replace the `student_id` uses: fixtures need `student_profile_id`, via a new helper `profileOf(user)`.
  - New `describe('families')` with users famParent, famChildA, famChildB and famJoiner (4 new sessions), plus the existing studentC as outsider.
  - Family links are made through the RPCs under test. Cases = criteria 1–9.
- **`tests/helpers.mjs`:** `inviteAndAccept(inviter, accepter, args)` helper.
- **Unit tests:**
  - `tests/unit/reminders.test.ts`: recipients and texts (criterion 10).
  - `tests/unit/domain.test.ts`: month stats by profile.
  - New `tests/unit/otp.test.ts` only if `otp.ts` gets pure logic (code format check `^\d{6}$`).
- **E2E:**
  - New `tests/e2e/family.spec.mjs`: serial, own users created via `createUser`, clipboard permission granted.
  - New `tests/e2e/login.spec.mjs`: OTP sign-in.
  - Existing booking and lessons specs updated for the new columns.

## 6. Verification
```bash
npx tsc --noEmit && npx expo lint && npm test
npm run db:apply && npm run db:apply          # second run applies nothing
npm run test:rls
npm run build:web && E2E_PORT=8213 npx playwright test --workers=1
npx expo-doctor
npx expo prebuild --clean --no-install --platform ios && npx expo prebuild --clean --no-install --platform android && rm -rf ios android
npx expo export --platform ios --output-dir /tmp/x-ios && npx expo export --platform android --output-dir /tmp/x-android
npm run check-secrets && bash scripts/check-secrets.sh --self-test
node scripts/screenshots.mjs --url http://localhost:3000/mifgash/
```
Port 8213 must be on the auth redirect allow-list, but only for the magic-link fallback; OTP needs no redirect.

## 7. Risks / open questions
- **Auth config for Gilad** (Management API `PATCH /v1/projects/splafkvueovbfavyllfd/config/auth`):
  - `mailer_otp_length: 6`.
  - `mailer_templates_magic_link_content` and `mailer_templates_confirmation_content` must include `{{ .Token }}`; keep `{{ .ConfirmationURL }}` for the fallback link.
  - Hebrew subjects.
  - Until this is applied, new sign-ups get a link-only confirmation email and cannot type a code.
- **Reminders function deploy:** the deployed `send-lesson-reminders` selects `student_id`, so after 0017 it fails until the new version is deployed. Deploy right after `db:apply`; the 2-hour reminder windows catch one missed 30-minute run. Who deploys?
- **No leave/remove-member flow:** with the merge rule, someone in a multi-member family can never join another one. Acceptable for v1?
- **Snapshot names:** a tutor keeps seeing the name from booking time after a rename. Acceptable, or should tutors read live names? That needs a tutor policy on student_profiles.
- **Booking vs. accept race:** a booking that races an accept merging the same profile fails on one side with an FK or serialization error, and the user retries.
