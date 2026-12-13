# Bagrut units (יחידות לימוד)

## Goal
Under **בגרויות**, tutors may optionally declare which unit levels they teach per subject; students may filter by those units. Options match real bagrut tracks only (see `../RESEARCH.md`, cited in `domain.ts`).

## Non-goals
- `tutor_alerts` / saved-filters branch integration (keep `TutorFilters.units?: string[]` only).
- Music or psychometric subjects.
- UI for subjects with a single valid unit level (store nothing for them).

## Acceptance criteria
1. [ ] `BAGRUT_UNITS` + pure helpers in `domain.ts` (import-free); single-option subjects excluded from UI/storage.
2. [ ] `tutors.bagrut_units text[]` migration `0031`: vocabulary check + before-write trigger pruning tokens whose subject ∉ `subjects` or **בגרויות** ∉ `levels`; grants like `subjects`; demo seed data (+ seed script).
3. [ ] `become-tutor`: multi-select unit chips per subject (2+ options) when **בגרויות** selected; prune on subject/level change; optional.
4. [ ] Search: `FilterSheet` unit chips when **בגרויות** + picked subjects with choices; `tutorQueryFilters` OR-overlap logic; chips/count/query pruning.
5. [ ] `TutorCard` + `tutor.tsx` compact display (`4–5 יח׳` / `3, 5 יח׳`); neutral when empty.
6. [ ] Unit tests (mapping, format, prune, `tutorQueryFilters`); RLS cases (valid update, bad token 23514, other user denied).
7. [ ] E2e: tutor sets units in `become-tutor` (persist); browse filters by units (count = list).

## Files
- `src/lib/domain.ts`, `src/lib/api.ts`
- `src/app/become-tutor.tsx`, `src/components/FilterSheet.tsx`, `src/app/(tabs)/index.tsx`
- `src/components/TutorCard.tsx`, `src/app/tutor.tsx`
- `supabase/migrations/0031_bagrut_units.sql`, `scripts/seed-demo.mjs`
- `tests/unit/domain.test.ts`, `tests/unit/filterSheet.test.ts`
- `tests/rls/rls.test.mjs`
- `tests/e2e/bagrut-units.spec.mjs` (new)

## Tests
- Unit: `bagrutUnitTokens`, `formatBagrutUnitsRange`, `pruneBagrutUnits`, `tutorQueryFilters` with units.
- RLS: owner valid tokens; `מתמטיקה:99` → 23514; stranger cannot update.
- E2e: self-cleaning throwaway users; `--workers=1` when run.

## Verification
```bash
npx tsc --noEmit && npx expo lint && npm test && npm run build:web
npm run test:rls   # after db:apply at merge
npx playwright test tests/e2e/bagrut-units.spec.mjs --workers=1
```
Migration: apply only at merge via `npm run db:apply` (records `schema_migrations`).

## Risks
- Saved-search branch will need `units` on alerts; shape is token array only.
- PostgREST `or(not.bagrut_units.ov,…)` must match sheet count; covered by shared `tutorQueryFilters`.
- Tanakh token quoting in array literals (`תנ"ך:2`).