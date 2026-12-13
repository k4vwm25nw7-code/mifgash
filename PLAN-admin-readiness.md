# PLAN: admin readiness hints for pending tutors (backlog B-19)

## Goal
In src/app/admin.tsx the pending-tutor cards show whether the tutor is ready to approve: lesson types and weekly hours present or missing, and a clear way to open their profile. Stacked on PR #34 (branch chore/test-data-hygiene), which already makes approval fail for tutors without lesson types (and shows a Hebrew error).

## Non-goals
No migration, no RLS change (admins can already select lesson_types and availability_rules). No change to approval logic.

## Acceptance criteria
1. src/lib/api.ts: new `listTutorReadiness(tutorIds: string[]): Promise<Record<string, { lessonTypes: boolean; hours: boolean }>>`: two selects (lesson_types.tutor_id and availability_rules.tutor_id filtered with .in('tutor_id', ids)), empty input returns {} without queries, every requested id has an entry.
2. admin.tsx: the admin data load fetches readiness for the pending tutors (inside the existing fetchAdminData flow; an error shows the existing error state). Each pending card shows two small indicators: "סוגי שיעורים ✓" / "חסרים סוגי שיעורים", "שעות פעילות ✓" / "חסרות שעות פעילות" (use theme tokens; green/red tone as other status chips in the app; never rely on colour alone), plus a visible text link/button "צפייה בפרופיל" that opens the tutor page (the card may already be tappable: keep that, add the explicit hint). The "אישור" button stays enabled (the server refuses and explains), but when lesson types are missing show the hint under the indicators: "לא ניתן לאשר עד שיוסף סוג שיעור".
3. A pure helper (e.g. in src/lib/domain.ts) for the indicator labels with unit tests (all four combinations).
4. Update tests/e2e/music-admin.spec.mjs only if it breaks (the e2e pending tutor already gets a lesson type in global-setup).

## Files
src/app/admin.tsx, src/lib/api.ts, src/lib/domain.ts, tests/unit/*.

## Verify
npx tsc --noEmit && npx expo lint && npm test && npx expo export -p web --clear && npm run check-secrets
Do NOT run test:e2e, test:rls, seed or db:apply. Do not edit migrations.
