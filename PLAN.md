# Add study level "השכלה גבוהה" (plan)

**Goal:** Gilad: "תוסיף אופציה ללימודים בשלב השכלה גבוהה" - add the academic level "השכלה גבוהה" everywhere study levels exist.
**Non-goals:** new subjects, UI redesign, changing existing levels or existing tutor data, RLS/grant changes.

Levels are stored as Hebrew labels in `tutors.levels text[]`; `tutors_levels_check` (0009) limits them to the vocabulary.

## Acceptance criteria
1. [x] `LEVELS` in `src/lib/domain.ts` = `['יסודי', 'חטיבת ביניים', 'בגרויות', 'פסיכומטרי', 'השכלה גבוהה']` (new label last).
2. [x] Migration `supabase/migrations/0011_higher_education_level.sql`: drop `tutors_levels_check`, re-add it with the same list plus `'השכלה גבוהה'` after `'פסיכומטרי'`. No policy/grant/RLS change. Existing rows stay valid (superset). 0009 is not edited.
3. [x] Tutor profile edit (`become-tutor.tsx`) and filter sheet list the option from `LEVELS`, last among לימודים levels; profile page shows it when stored.
4. [x] Seed: demo tutor "איתי מזרחי" (מדעי המחשב, מתמטיקה) also has `'השכלה גבוהה'`.
5. [x] Unit tests updated: LEVELS length 5, exact list incl. the new label last; the vocabulary-vs-SQL test reads the latest constraint definition (0011) and matches `[...LEVELS, ...MUSIC_LEVELS]`.
6. [x] RLS test: a tutor can save `levels: ['השכלה גבוהה']`; unknown level still rejected (23514).
7. [x] E2E: a throwaway approved tutor with `'השכלה גבוהה'` is returned when filtering by that level in the sheet, and its profile shows the label. Test users cleaned up by the existing teardown.
8. [ ] Green: `npx tsc --noEmit`, `npx expo lint`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build:web`, `npm run check-secrets`.

## Files
- `src/lib/domain.ts`
- `supabase/migrations/0011_higher_education_level.sql` (new)
- `scripts/seed-demo.mjs`
- `tests/unit/domain.test.ts`, `tests/rls/rls.test.mjs`, `tests/e2e/browse.spec.mjs` (or a new e2e spec + global-setup if cleaner)
- `README.md` only if it lists the levels

## Verify
`npx tsc --noEmit && npx expo lint && npm test && npm run test:rls && npm run test:e2e && npm run check-secrets`
