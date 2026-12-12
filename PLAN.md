# Lesson management, add-to-calendar, tutor share + stats (plan)

**Goal:** after booking, both sides manage lessons in-app: reminders, tutor history, manual payment status, add-to-calendar; tutors share a short profile link and see monthly stats.
**Already there (not rebuilt):** student cancel/reschedule + past tab (my-bookings), tutor confirm/decline/cancel/reschedule (dashboard), `tutorShareUrl` + copy on the tutor page.
**Non-goals:** push/email reminders, student names or contact for tutors (profiles RLS stays own-or-admin; events say "תלמיד/ה"), online meeting links (not in the schema), new dependencies, RLS loosening.

## Acceptance criteria
1. [ ] Reminder card for the next **confirmed** lesson starting within 24h (or in progress) on my-bookings (student) and dashboard (tutor); pure `upcomingReminder` + unit test.
2. [ ] Dashboard has a "היסטוריה" view: past lessons (ended, or declined/cancelled), newest first.
3. [ ] Migration `0010_booking_payment.sql` (additive): `bookings.paid_via` (`null` | `bit` | `paybox`), select grant on that column only, RPC `set_booking_paid(p_booking, p_paid_via)` security definer, `search_path = ''`, only the booking's tutor with the tutor role, confirmed bookings only; execute revoked from `anon`. Applied with `npm run db:apply`; a second run applies nothing.
4. [ ] RLS tests: own tutor toggles and clears; student, other tutor, anon cannot; non-confirmed rejected; no direct update.
5. [ ] Tutor toggles "לא שולם / שולם ב-Bit / שולם ב-PayBox" on confirmed lessons (day view + history); student sees the status on the card.
6. [ ] "הוסף ליומן" on every upcoming confirmed booking (student + tutor): `.ics` data-URL download and Google Calendar template link with the other side's name (tutor's name for the student), lesson type, contact the viewer can read, location (online / in person + regions), note. Pure builders in `src/lib/calendar.ts` (UTC times, CRLF, escaping, 75-octet folding) + unit tests.
7. [ ] Short public link `/t?id=<22-char base64url id>` -> `/tutor?id=<uuid>` (new static route `t`, works with the 404 fallback); pure encode/decode + unit tests. Dashboard share card: link text + "שיתוף" (navigator.share, else clipboard).
8. [ ] Dashboard stats: distinct students and confirmed lessons in the current Israel month; pure `tutorMonthStats` + unit test.
9. [ ] E2E (`tests/e2e/lessons.spec.mjs`, own throwaway tutor + student): reminder visible to both, tutor marks paid and student sees it, calendar link content (.ics + Google), share link + stats, history, short link opens the profile. Existing specs stay green.
10. [ ] All green: tsc, lint, `npm test`, `test:rls`, `test:e2e`, `build:web`, `check-secrets`.

## Files
- `supabase/migrations/0010_booking_payment.sql`, `tests/rls/rls.test.mjs`
- `src/lib/calendar.ts` (new), `src/lib/domain.ts`, `src/lib/api.ts`
- `src/app/t.tsx` (new), `src/app/dashboard.tsx`, `src/app/my-bookings.tsx`
- `src/components/LessonExtras.tsx` (new: reminder, payment, add-to-calendar, share), `BookingCard.tsx`
- `tests/unit/calendar.test.ts` (new), `tests/unit/domain.test.ts`, `tests/e2e/{global-setup,lessons.spec}.mjs`

## Verify
```bash
npx tsc --noEmit && npx expo lint && npm test
npm run db:apply && npm run db:apply   # second run: nothing applied
npm run test:rls                        # wait ~60s before E2E (auth 429)
npm run test:e2e && npm run build:web && npm run check-secrets && bash scripts/check-secrets.sh --self-test
```

## Risks
- Rescheduling creates a new booking, so `paid_via` resets on the moved lesson (acceptable: payment usually follows the lesson).
- iOS Safari handles `text/calendar` data URLs differently from desktop; the Google link is the fallback.
- Live-project tests share the auth rate limit; runs are spaced ~60s apart.
