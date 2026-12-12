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

# Scope addition (Gilad, Dec 13 00:09): multi-select search filters

**Goal:** "אופציה לבחירה מרובה - לדוגמה כמה מקצועות ... ככה שזה יציג כל דבר שעומד לפחות באחת מהבחירות".
**Rules:** OR within subjects, OR within levels (incl. השכלה גבוהה). AND across dimensions (subjects vs levels vs region vs mode vs price vs day vs domain). Region stays single-select.
**Non-goals:** URL persistence (filters are React state only today; nothing is persisted), multi-select regions, new dependencies.

## Acceptance criteria
9. [ ] `TutorFilters.subject`/`level` become lists (`subjects?: string[]`, `levels?: string[]`, or keep names with array type - writer's choice, consistent). `tutorQueryFilters` emits `subjects=ov.{...}` for several subjects and `levels=ov.{...}` for several levels (overlap = OR); other filters unchanged. Empty list = no filter.
10. [ ] Filter sheet: subject chips and level chips toggle independently (several can be checked); selected chips show the selected style and expose checked state to assistive tech (`accessibilityState.checked`, and `aria-checked` on web).
11. [ ] Quick subject chips on the browse page toggle the same way.
12. [ ] Section header summaries and the search pill show multiple picks as "מתמטיקה +1" (first pick + count of the rest); applied level chips list each level or use the same summary.
13. [ ] Switching domain drops only the selected subjects/levels outside the new domain.
14. [ ] Clear-all exists: the sheet's "ניקוי" clears everything including multiple picks; the browse "ניקוי הכל" still works.
15. [ ] The sheet's live "הצגת N מורים" count uses the same multi-select query.
16. [ ] Unit tests for the OR filter logic (several subjects, several levels, subjects + levels combined = AND of two overlaps, single value still works, empty).
17. [ ] E2E: select two subjects (e.g. מתמטיקה + פיזיקה) and assert the results equal the union; select two levels incl. השכלה גבוהה; cleaned up.
18. [ ] All checks green as in criterion 8.

## Files
- `src/lib/domain.ts`, `src/lib/api.ts` (only if types require), `src/components/FilterSheet.tsx`, `src/app/index.tsx`, `src/components/Chip.tsx` (aria-checked if needed)
- `tests/unit/*.test.ts`, `tests/e2e/browse.spec.mjs`
