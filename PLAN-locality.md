# Locality coverage plan

## Goal
Replace coarse region search with Israeli locality (יישוב) coverage: tutors define base + radius + manual extras/exclusions; students pick a locality; matching uses server-computed `coverage_locality_ids`.

## Non-goals (this branch / later steps)
FilterSheet, `index.tsx` search query, TutorCard distance, become-tutor/tutor UI, seed, AsyncStorage, E2E, README attribution, parallel PR subjects/levels OR filter.

## Acceptance criteria
1. `0013_localities.sql` + `0014_localities_data.sql` apply cleanly; ~1305 localities readable by anon/authenticated.
2. Tutors: nullable coverage inputs; trigger fills `coverage_locality_ids`; cardinality/id/radius rules enforced; no client write on `coverage_locality_ids`.
3. `domain.ts`: `distanceKm`, `coveredLocalities`, `searchLocalities`, `coverageSummary` (import-free) with unit tests green.
4. `test:rls` covers localities read-only, coverage trigger, grants, cross-user denial, haversine SQL↔TS parity.
5. `tsc`, `lint`, `npm test`, `build:web` pass (build:web in final integration step if not required here — run lint/tsc/test per step 1–2 brief).

## Files (step order)
| Step | Path | Change |
|------|------|--------|
| 1 | `supabase/migrations/0013_localities.sql` | `localities`, `distance_km`, tutor columns, trigger, GIN, RLS, grants |
| 1 | `supabase/migrations/0014_localities_data.sql` | CBS insert (generated) |
| 2 | `src/lib/domain.ts` | Locality helpers |
| 2 | `tests/unit/locality.test.ts` | Unit tests |
| 2 | `tests/rls/rls.test.mjs` | RLS cases |
| 3+ | `become-tutor.tsx`, `tutor.tsx`, `FilterSheet`, `index.tsx`, `TutorCard`, `api.ts`, seed | Later |

## Tests
- Unit: distance, coverage set math, autocomplete normalization/ranking, summary Hebrew strings.
- RLS: localities CRUD denial; coverage compute (near/far); invalid id; radius range; no direct `coverage_locality_ids` update; other user blocked; 3× haversine parity.

## Verification
```bash
npm run db:apply
npx tsc --noEmit && npx expo lint && npm test && npm run test:rls
```

## Risks
- Migration number collision with open PRs (renumber at merge).
- Full locality list (~1300 rows) client payload size (accepted).
- Trigger scans all localities per update (~1.3k rows; OK at tutor-edit rate).
- Concurrent FilterSheet PR may conflict on `domain.ts` `tutorQueryFilters` (search step last).