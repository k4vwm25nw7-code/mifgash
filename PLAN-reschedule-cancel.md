# PLAN: smooth lesson reschedule + cancel confirmation

Branch: fix/reschedule-smooth-cancel-confirm. Writer: Claude Code. Reviewer: Cursor composer-2.5 (read-only).

## Root cause (reproduced in Playwright WebKit, iPhone 390x844, local build and live; evidence in /workspace/apps/mifgash-reschedule-shots/before-local and before-live)
Tapping "העברה למועד אחר" in "השיעורים שלי" (src/app/(tabs)/my-bookings.tsx startMoving, ~L333; same pattern in src/app/(tabs)/dashboard.tsx, the "העברה" button + movingId):
1. The button turns into a spinner (Button busy replaces the label, so the button collapses to a small circle: layout jump) while getTutor + getCalendar load; nothing else moves for ~550ms ("stuck").
2. Then the inline SlotPicker mounts inside the expanded card with no transition: its skeleton pops in (card height jumps), and ~150-200ms later getBusy resolves and the real content (day strip, period headers, slots) replaces the skeleton with a different height (second jump).
3. Picking a slot does router.push('/book?reschedule=') : a full-screen skeleton (3 sequential fetches in book.tsx loadLessonType), then a form, then a success screen, then router.push('/my-bookings') remounts the list: full-page skeleton (BookingCardSkeleton x3) before the new time appears.
So the open animation never plays and the content pops in 2-3 times.

## Goal
Opening the change-time picker is one smooth 300ms ease-out motion at a stable height; picking a slot and confirming happens in the same sheet; the card updates in place; no full-screen navigation, no skeleton flash.
Plus (approved by Gilad): "ביטול השיעור" must ask for confirmation first.

## Non-goals
No DB/RPC/migration changes. No new dependency. No redesign of SlotPicker's look. "דחייה" (decline) of a pending request on the tutor dashboard stays immediate.

## Design
- Use the app's existing BottomSheet from '@/components/LazySheet' (300ms ease-out, no bounce, tall prop gives a fixed height so late content cannot grow it), as tutor.tsx does for booking.
- New src/components/MoveLessonSheet.tsx: props { open, onClose, booking, tutor, calendar (or null while loading), onMoved(result, startsAt) }. Title "העברת השיעור". Step 1: SlotPicker (excludeStart = booking.starts_at). When a slot is chosen, step 2 in the SAME sheet (content swap, fixed height, fade via the existing Enter/useEnter, no layout change): summary "להעביר את השיעור ל<formatDayLabel> · <formatTimeRange> עם <tutor>?", the line cancelBeforeLessonPhrase(tutor.cancel_window_hours, {reschedule:true}), buttons "העברה למועד הזה" (primary, busy while saving, double-tap guarded) and "חזרה" (secondary, back to step 1). Errors from rescheduleBooking use the same Hebrew mapping as book.tsx bookingError (move it to a small shared function in src/lib/domain.ts or keep one copy; no duplicates) and show in a Banner inside the sheet; a taken slot returns to step 1 and refreshes busy ranges. The sheet closes exactly once after success.
- SlotPicker: accept optional prefetched busy data is NOT needed; instead keep its loading skeleton but make it the same footprint as the real content isn't required because the sheet is tall. When loaded content replaces the skeleton, fade it in (Enter) so it does not pop. Do not change its behaviour on tutor.tsx beyond that fade.
- Opening: tapping "העברה למועד אחר" opens the sheet immediately (state: movingId). The button never turns into a spinner and keeps its label. getTutor + getCalendar are fetched after opening (or already cached from a prefetch when the card was expanded) and the sheet shows the slot skeleton until ready. If the fetch fails: close the sheet and show the existing error Banner.
- my-bookings.tsx: after a successful move, replace the old booking in local data with {...old, id: result.booking_id, starts_at, ends_at (start + lesson minutes), status: result.booking_status} (optimistic, in place), collapse the expanded card, show ONE success Banner (role=status) at the top of the list: confirmed -> "השיעור הועבר ל<day> · <time>", pending -> "בקשת ההעברה נשלחה וממתינה לאישור המורה", then refetch silently (no skeleton, data stays on screen). Remove the router.push('/book') path and the old inline picker.
- dashboard.tsx (tutor): same sheet for "העברה"; after success refetch silently without clearing data; same single success Banner.
- book.tsx: reschedule mode becomes unused, so remove it (reschedule param, loadLessonType's reschedule branch, 'העברת השיעור' copy, backHref logic). book.tsx stays for new bookings only.
- Cancel confirmation: new src/components/ConfirmCancelSheet.tsx using BottomSheet (not tall): title "לבטל את השיעור?", body "בטוח/ה שברצונך לבטל את השיעור ביום <weekday> <d/m> · <time range> עם <tutor>?" (on the tutor dashboard: "...עם <student name>"; use booking.student_name via bookingStudentLabel), the existing cancel-window text unchanged where it is shown today, buttons "כן, לבטל" (Button variant destructive, busy while saving, disabled while busy = double-tap guard) and "חזרה" (secondary). The sheet does not close on backdrop tap while busy. Cancel happens only from "כן, לבטל". On success: close the sheet once, patch the booking status to cancelled locally (it leaves "קרובים" for "עברו" like before), collapse the card, one success Banner "השיעור בוטל", silent refetch. On failure keep the existing error text and close nothing silently (show it as Banner inside the sheet).
  Apply to my-bookings.tsx (student "ביטול השיעור") and dashboard.tsx (tutor "ביטול" button; "דחייה" unchanged, "אישור" unchanged).
- Motion: 300ms ease-out only through BottomSheet (sheetOpen token); no new springs; honour reduced motion (Enter/useEnter already does).

## Acceptance criteria
1. Tapping "העברה למועד אחר" opens a BottomSheet immediately, the button label never changes to a spinner, and the sheet height is the same before and after slots load (tall).
2. Choosing a slot shows a confirm step in the same sheet; confirming calls rescheduleBooking once (double tap guarded), closes the sheet once, and shows exactly one success Banner; the card list shows the new time without the full-page skeleton and without leaving /my-bookings.
3. No navigation to /book for rescheduling; book.tsx has no reschedule code left; no unused exports/imports.
4. "ביטול השיעור" (student) and "ביטול" (tutor) open the confirm sheet; nothing is cancelled until "כן, לבטל"; "חזרה" / backdrop / ✕ cancel nothing; while busy, buttons are disabled; one success Banner.
5. A taken slot (reschedule error) shows the Hebrew error in the sheet and returns to the slot step.
6. Unit test for any new pure helper; e2e: update tests/e2e/booking.spec.mjs step f (cancel now needs the confirm step; assert the status is still not cancelled after the first tap and the dialog "לבטל את השיעור?" is visible; "חזרה" keeps it), and add an e2e for the reschedule flow in the sheet (student moves a booking with a throwaway tutor like the other specs; asserts the sheet closes, URL stays /my-bookings, the new time is shown, one status banner). Tests clean up their users (use createUser/state like other specs).
7. npx tsc --noEmit, npx expo lint, npm test, npm run build:web pass; relevant e2e pass with --workers=1.

## Files
src/components/MoveLessonSheet.tsx (new), src/components/ConfirmCancelSheet.tsx (new), src/components/SlotPicker.tsx (fade only), src/app/(tabs)/my-bookings.tsx, src/app/(tabs)/dashboard.tsx, src/app/book.tsx, src/lib/domain.ts (only if a shared helper/message is needed), tests/e2e/booking.spec.mjs, tests/e2e/reschedule.spec.mjs (new), tests/unit/* if a pure helper is added, AGENTS.md (one line: reschedule and cancel use sheets; /book is for new bookings only).

## Verify
npx tsc --noEmit && npx expo lint && npm test && npm run build:web ; E2E_PORT=8431 npx playwright test tests/e2e/booking.spec.mjs tests/e2e/reschedule.spec.mjs --workers=1
Note: the e2e config's webServer port comes from E2E_PORT (use 8431? a server already runs there from the harness: use E2E_PORT=8432 instead).

## Added scope (Gilad, explicit): all slot groups open by default
In SlotPicker (used by the tutor-page "בחירת מועד" sheet and by the reschedule sheet) the time-of-day groups (בוקר / צהריים / ערב) must ALL be expanded by default so every slot of the chosen day shows without tapping. Keep the group headers; tapping a header collapses/expands that group (per day, as expandedByDay does now). Default expansion = every period of the day's groups; when the user chooses another day, that day's groups are all open again unless the user toggled them. No height jump when the sheet opens or the day changes with everything open: the sheet is tall and its content scrolls (ScrollView inside BottomSheet), so a long list (e.g. 12 slots per group) must scroll nicely; do not add nested scroll views. Update tests: tests/e2e helpers (clickFirstSlotButton in tests/e2e/lib.mjs) must still work, add an assertion in an e2e (tutor-page booking sheet, tests/e2e/booking.spec.mjs or browse) that all groups have aria-expanded true (or all their slots visible) right after the sheet opens, and collapsing one group hides only its slots. Add a unit test only if a pure helper is introduced.
Do NOT touch the small notice text under the slots in src/app/tutor.tsx ("המורה מאשר/ת כל הזמנה ... פרטי התשלום יוצגו ..."): another worker is editing that string.
Also add SlotPicker.tsx to the file list above for this change.

