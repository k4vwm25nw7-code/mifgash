# PLAN: compact booking slots and day strip (backlog B-16)

## Goal
The booking sheet (src/components/SlotPicker.tsx, used from src/app/tutor.tsx and src/app/book.tsx) no longer shows a wall of ~33 chips, and the last day in the strip is not silently cut off.

## Non-goals
No change to slot computation (computeSlots), granularity or what can be booked; every slot stays reachable. No new dependency.

## Acceptance criteria
1. Slots of the chosen day are grouped under three headers by Israel local time: "בוקר" (before 12:00), "צהריים" (12:00-16:59), "ערב" (17:00 onwards). Only non-empty groups render. Each header is a button (accordion, accessibilityState expanded) that shows the group name and the count, e.g. "ערב · 12 מועדים". The group containing the earliest slot of the day is expanded by default (and whenever the day changes); others are collapsed but one tap opens them. Slot chips inside a group use a compact 4-per-row grid. Extract the pure grouping into src/lib (e.g. groupSlotsByPeriod) with unit tests: boundaries 11:59/12:00/16:59/17:00, empty groups omitted, order preserved.
2. Day strip: the horizontal strip shows an end-edge fade on web (a pointer-events none absolutely positioned View with the same CSS linear-gradient approach used in src/components/theme.ts, background -> transparent) whenever there is more to scroll; native keeps the plain strip. Simplest correct approach: always render the fade on the leading scroll edge in RTL (check which edge in RTL the strip overflows) and keep the content padded so the last day can be scrolled fully into view.
3. Cancellation copy: where the screens print "ביטול עד {n} שעות לפני השיעור" (src/app/tutor.tsx ~line 670 and src/app/book.tsx ~line 273), when cancel_window_hours is 0 print "אפשר לבטל עד תחילת השיעור" instead; otherwise unchanged. Put the sentence builder in one helper (src/lib/format.ts or domain.ts) with a unit test, used by both screens.
4. E2E specs that click a slot (tests/e2e/booking.spec.mjs, lessons.spec.mjs, others: grep for slot selection) still work: if a slot chip is inside a collapsed group the test must expand it; update the helpers in tests/e2e/lib.mjs rather than each spec if possible.

## Files
src/components/SlotPicker.tsx, src/lib/ (new helper + domain/format), src/app/tutor.tsx, src/app/book.tsx (copy line only), tests/unit/*, tests/e2e/*.

## Verify
npx tsc --noEmit && npx expo lint && npm test && npx expo export -p web --clear && npm run check-secrets
Do NOT run test:e2e, test:rls, seed or db:apply. Do not edit src/app/admin.tsx, src/app/(tabs)/profile.tsx, src/app/privacy.tsx or supabase/migrations (other PRs touch them).
