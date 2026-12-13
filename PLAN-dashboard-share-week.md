# PLAN: tutor dashboard share card and compact empty week (backlog B-12)

## Goal
In src/app/(tabs)/dashboard.tsx: the "שיתוף הפרופיל" card stops printing the long raw URL, and the week calendar is not a tall empty grid.

## Non-goals
No change to how bookings are fetched or the data model. Do not touch src/app/admin.tsx, profile.tsx, privacy.tsx.

## Acceptance criteria
1. ShareProfile (in dashboard.tsx, find it): show a short title "הקישור לפרופיל שלי" and the hint "תלמידים שמקבלים את הקישור יכולים לקבוע שיעור איתך" (when the tutor is not approved keep the existing approval caveat text), with two buttons: "העתקת קישור" (existing copy behaviour) and "שיתוף" (existing share behaviour; on web where navigator.share is missing, hide the share button or fall back to copy). The raw URL is not shown as visible text, but stays available to assistive tech through the buttons' behaviour. Keep existing confirmation feedback (e.g. "הקישור הועתק").
2. WeekCalendar (src/components/WeekCalendar.tsx) and gridHours (src/lib/domain.ts): when no booking in the shown week falls outside it, the default visible range is 08:00-22:00 (14 rows) instead of 06:00-24:00; it still widens to include any booking outside that range (as today). Update tests in tests/unit for gridHours accordingly.
3. Reduce HOUR_HEIGHT in WeekCalendar only if text/blocks stay legible (min 14 px for block height already enforced); keep tap targets for day headers. An empty week with no bookings shows a single muted line under the grid header: "אין שיעורים בשבוע הזה" (the grid itself can stay, but compact).
4. E2E tests that look for the share URL text on the dashboard (grep tests/e2e for 'שיתוף', 't?id=' etc.) are updated.

## Files
src/app/(tabs)/dashboard.tsx, src/components/WeekCalendar.tsx, src/lib/domain.ts, tests/unit/*.test.ts (gridHours), tests/e2e/*.mjs as needed.

## Verify
npx tsc --noEmit && npx expo lint && npm test && npx expo export -p web --clear && npm run check-secrets
Do NOT run test:e2e, test:rls, seed or db:apply. Do not edit src/app/admin.tsx, src/app/(tabs)/profile.tsx, src/app/privacy.tsx or supabase/migrations (other PRs touch them).
