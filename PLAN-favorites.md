# Plan: מועדפים (favorites)

## 1. Goal / non-goals
Goal: signed-in students (and admins) save tutors with a heart on TutorCard and the tutor profile, and see them in a new מועדפים tab. Non-goals: tutors favoriting, notes/lists/sorting, sharing favorites, push or email about favorites, offline queueing, a row cap (the PK + FK already bound rows to one per approved tutor; a cap trigger adds complexity for no real risk).

## 2. Acceptance criteria
1. Student/signed-out bar (right to left): חיפוש, מועדפים, השיעורים שלי, פרופיל; tutor bar and role-loading skeletons (now 3 placeholders + פרופיל) unchanged in shape.
2. Signed-out מועדפים tab shows `SignInPrompt` ("כדי לראות את המועדפים שלך יש להתחבר."); a signed-out heart tap opens `/profile` (sign-in).
3. Heart on every search TutorCard and on `/tutor` for students/admins/signed-out; never for tutors (incl. role loading) and never on a tutor's own profile.
4. Heart: `role="button"`, `aria-pressed`, label "שמירה במועדפים"/"הסרה ממועדפים", ≥44pt hit area; tapping it never opens the profile; tapping the card still does.
5. Toggle is instant; on failure the state rolls back and a short Hebrew error shows ("השמירה נכשלה, נסו שוב").
6. Favorites tab lists saved approved tutors with TutorCard (newest first), `LoadingState`/`ErrorState`, and `EmptyState` with a CTA to search; unsaving there removes the card.
7. Favorite ids load once per signed-in user, are shared by cards/profile/tab, and are cleared on sign-out or account switch (keyed by user id + `sessionVersion`).
8. DB: users see/insert/delete only their own rows; anon nothing; no update; favoriting a non-approved tutor or yourself is rejected.

## 3. Files
- `supabase/migrations/0017_favorites.sql` (highest on main/branches is 0016; re-check `git ls-tree origin/main supabase/migrations` before writing): table `public.favorites (student_id uuid not null references auth.users(id) on delete cascade, tutor_id uuid not null references public.tutors(id) on delete cascade, created_at timestamptz not null default now(), primary key (student_id, tutor_id), check (student_id <> tutor_id))`; `create index favorites_tutor_idx on (tutor_id)` (PK covers student_id lookups); RLS on; `revoke all ... from anon, authenticated`; `grant select (student_id, tutor_id, created_at)`, `grant insert (student_id, tutor_id)`, `grant delete` to authenticated; policies `favorites_select_own`/`_delete_own` `using (student_id = (select auth.uid()))`; `favorites_insert_own` `with check (student_id = (select auth.uid()) and exists (select 1 from public.tutors t where t.id = tutor_id and t.status = 'approved'))`. Decision: require approved at insert (simplest safe rule: no probing/saving pending or rejected tutors via the FK; the subquery runs under the caller's tutors RLS and hits the PK). Rows for a tutor later unlisted stay but are filtered out on read.
- `src/lib/favorites.ts` (import-free): `toggleFavorite(set, id, on) -> Set`, `applyToggle`/`rollback` helpers returning new sets (pure, idempotent).
- `src/lib/api.ts`: `listFavoriteIds()`, `listFavoriteTutors()` (`from('favorites').select('created_at, tutors!inner(TUTOR_COLUMNS)').eq('tutors.status','approved').order('created_at',{ascending:false})` → `Tutor[]`; `!inner` + status filter so admins/own rows never leak non-approved), `addFavorite(userId, tutorId)`, `removeFavorite(userId, tutorId)`.
- `src/lib/favoritesContext.tsx`: `FavoritesProvider` + `useFavorites()` → `{ ids, ready, isFavorite, toggle(tutorId), canFavorite(tutorId) }`; fetches in an effect when signed in and role ≠ tutor; resets on user/version change; drops stale responses (version check, like `auth.tsx`). Mounted inside `AuthProvider` in `src/app/_layout.tsx`.
- `src/components/FavoriteButton.tsx`: heart/heart-outline Ionicons, 44pt `Pressable`, a11y props, calls `event.preventDefault?.()`/`stopPropagation()`; signed-out → `router.push('/profile')`; renders null when `!canFavorite`; error via a small inline toast text.
- `src/components/TutorCard.tsx`: render `FavoriteButton` as an absolutely-positioned sibling of the `Link` inside the `Animated.View` (not nested in the anchor: valid HTML on web, no press bubbling); optional `favorite` prop default true.
- `src/app/tutor.tsx`: heart in the hero next to the name; hidden when `userId === tutor.id` or role is tutor.
- `src/app/(tabs)/favorites.tsx`: new tab screen (pattern of `my-bookings.tsx`); refetches list on focus and when ids change.
- `src/app/(tabs)/_layout.tsx`: `<Tabs.Screen name="favorites" />`. `src/lib/nav.ts`: `TabName` + `'favorites'`, `TabIcon` + `'heart'`, 4 student tabs, 3 skeletons while loading.
- `scripts/screenshots.mjs`: fixture for `/rest/v1/favorites` (ids + embedded tutors from existing fixtures; empty for the empty shot); shots `v7-favorites-empty`, `v7-favorites` (+ search with a filled heart); update the count line in AGENTS.md.
- `AGENTS.md`: Layout (favorites tab, `favorites.ts`, provider), Database rules (favorites table rules above), screenshots line.

## 4. Tests
- `tests/unit/favorites.test.ts`: add, remove, idempotent add/remove, rollback restores previous set, input set not mutated.
- `tests/unit/nav.test.ts`: 4 student tabs, route list includes `favorites`, loading = 3 skeletons + פרופיל, unique keys.
- `tests/rls/rls.test.mjs` `describe('favorites')` (throwaway users, deleted in `after()`): A inserts/selects/deletes own; A cannot select B's, insert as B, or delete B's (0 rows affected, B's row intact); anon select/insert error; update denied; duplicate insert → 23505; pending tutor → RLS error; self-favorite rejected; deleting the student user and the tutor cascades; schema check: RLS on, no anon grants, no update grant, no demo tutor change.
- `tests/e2e/favorites.spec.mjs`: student hearts a tutor in search → appears in מועדפים → unhearts → EmptyState; card tap still opens profile; signed-out tab shows sign-in prompt; failed insert (`failRequests(page,'favorites')`) rolls back; `finally` deletes the user (cascade removes rows).
- `tests/e2e/tabs.spec.mjs`: expect 4 student tabs in RTL order; tutor unchanged.

## 5. Verify
```bash
npx tsc --noEmit && npx expo lint && npm test
npm run db:apply && npm run db:apply   # second run applies nothing
npm run build:web && E2E_PORT=8140 npm run test:e2e -- --workers=1
npx expo export --platform ios --output-dir /tmp/x-ios && npx expo export --platform android --output-dir /tmp/x-android
npx expo-doctor && npm run check-secrets && bash scripts/check-secrets.sh --self-test
node scripts/screenshots.mjs --url http://localhost:3000/mifgash/
npm run test:rls   # once, at the end
```

## 6. Risks
- Migration number collision with a parallel branch → re-check before `db:apply`; never renumber after applying.
- Nested pressable in `Link asChild` breaks web semantics/press → sibling overlay; E2E asserts card tap still navigates.
- Embedded select without `!inner` leaks pending/own tutors to admins/tutors → `!inner` + status filter, RLS test covers it.
- Stale ids after account switch → key by user id + version; E2E signs in fresh per test.
- Tab bar width with 4 Hebrew labels at 390px → check screenshots; keep labels short.
- Static render: provider must not touch storage during render (fetch in effects only).
