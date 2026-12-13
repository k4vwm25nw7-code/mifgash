# PLAN: date picker for days off (backlog B-11)

## Goal
The ימי חופש form in src/app/(tabs)/availability.tsx (around lines 380-435) stops asking for typed "YYYY-MM-DD" and the developer-style error "תאריך בפורמט YYYY-MM-DD".

## Non-goals
No new npm dependency. No change to the time_off data model or API. No change to other parts of the availability screen.

## Acceptance criteria
1. New src/components/DateField.tsx (web): label, Hebrew UI, a styled `<input type="date">` (render via react-native-web by creating the element with `React.createElement('input', {type:'date', ...})` inside a View; value/onChange in "YYYY-MM-DD"; min = today in Israel for "מתאריך"; for "עד תאריך" min = the chosen first day), matching the Field look (height, border, radius, font from theme tokens), text direction ltr so the date renders correctly, accessible label.
2. New src/components/DateField.native.tsx: a masked numeric text input in DD/MM/YYYY (placeholder "DD/MM/YYYY", inserts the slashes while typing, keyboardType number-pad) that converts to/from the ISO "YYYY-MM-DD" the screen stores. Both files export the same props: { label, value (ISO or ''), onChange(iso or ''), min?: string, error?: string }.
3. Pure helpers in src/lib/ (e.g. dateInput.ts): isoToDisplay, displayToIso (returns null if not a real calendar date, e.g. 31/02/2027), maskDateInput. Unit tests in tests/unit/dateInput.test.ts: valid, invalid day/month, leap day, partial input, empty.
4. availability.tsx uses DateField for both fields; validation message becomes "יש להזין תאריך תקין" and "תאריך הסיום לא יכול להיות לפני תאריך ההתחלה" when last < first (check the existing validation; keep its other rules). The list of saved days off keeps working; consider showing dates as DD/MM/YYYY in titles only if trivial, otherwise leave.
5. Existing E2E (tests/e2e/tutor-edit.spec.mjs and any spec that fills the days off fields by placeholder/label) is updated to the new control (on web: `page.getByLabel('מתאריך').fill('2027-01-05')` works with input type=date). Search tests/e2e for 'YYYY-MM-DD' and fix them.

## Files
src/components/DateField.tsx, src/components/DateField.native.tsx, src/lib/dateInput.ts, tests/unit/dateInput.test.ts, src/app/(tabs)/availability.tsx, tests/e2e/*.mjs that fill the date fields.

## Verify
npx tsc --noEmit && npx expo lint && npm test && npx expo export -p web --clear && npm run check-secrets
Do NOT run test:e2e, test:rls, seed or db:apply. Do not edit src/app/admin.tsx, src/app/(tabs)/profile.tsx, src/app/privacy.tsx or supabase/migrations (other PRs touch them).
