# PLAN: tutor join form: photo before the first save, collapsed subject groups, next-steps checklist (backlog B-17)

## Goal
src/app/become-tutor.tsx: a new tutor can pick a photo before the first save (it is uploaded right after the tutor row is created, in the same submit), the long subject chip list is collapsed by default, and after the first save a short "הצעדים הבאים" checklist shows what is still missing.

## Non-goals
No migration, no RLS/storage policy change. No change to approval logic or the dashboard. Do not touch admin.tsx, profile.tsx, privacy.tsx, FilterSheet.tsx, LocalityPicker.tsx.

## Acceptance criteria
1. Photo before first save: the PhotoPicker works when the tutor row does not exist yet. Chosen image is kept in local state (preview via a local object URL / the picked JPEG blob), and on submit the flow is: saveTutor (creates the row) -> uploadAvatar(userId, jpeg) from src/lib/api.ts / chooseAndUploadAvatar helpers in src/lib/avatar.ts. If the upload fails after the row was created, the form shows an error "הפרופיל נשמר, אבל התמונה לא הועלתה. אפשר לנסות שוב מכאן." and stays on the edit view with the picker still available (the row exists, so the normal picker now works). No orphan files. Existing behaviour for already-saved tutors is unchanged. The old hint "אחרי השמירה אפשר להוסיף תמונת פרופיל" is removed.
2. Subject groups (לימודים / כלי נגינה) are collapsed by default as accordions that show the count of selected subjects in the header (e.g. "לימודים · 2 נבחרו"); a group with selected subjects starts expanded when editing an existing profile. Chips keep their existing accessibility roles.
3. After a successful first save (new tutor only) show a "הצעדים הבאים" card: three rows with state (photo uploaded ✓/missing, lesson types ✗ until added, weekly hours ✗ until added) and a button "להוספת סוגי שיעורים ושעות" that goes to /availability. Keep it simple; derive photo from state, and lesson types/hours as not-yet-done (a new tutor has none).
4. Pure logic (selected count labels, next-steps state) lives in src/lib with unit tests; tests/e2e/tutor-edit.spec.mjs (or a new spec) gets a case for the new-tutor flow if feasible with the existing throwaway users (a user without a tutor row: check tests/e2e/lib.mjs / global-setup for one); otherwise explain what could not be covered.

## Files
src/app/become-tutor.tsx, src/lib/avatar.ts, src/lib/ (new helper), tests/unit/*, tests/e2e/*.

## Verify
npx tsc --noEmit && npx expo lint && npm test && npx expo export -p web --clear && npm run check-secrets
Do NOT run test:e2e, test:rls, seed or db:apply.
