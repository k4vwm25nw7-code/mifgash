# PLAN: bottom tab bar (T-tabs)

## 1. Goal
Main pages switch through a polished, role-aware Hebrew bottom tab bar (Expo Router JS `Tabs`, web + native), with booking and tutor profiles opening above it.
Non-goals: no favourites page, no new data/screens beyond a thin profile tab, no DB/RLS change, no native tabs (`expo-router/unstable-native-tabs`), no BottomSheet.tsx edits, no redesign of existing screen bodies.

## 2. Acceptance criteria
1. `tabItems()` unit tests pass: signed-out and student/admin = [חיפוש, השיעורים שלי, פרופיל]; tutor = [לוח מורה, זמינות, פרופיל]; while `roleLoading` the middle and first cells are skeletons (no student tab flashes for a tutor).
2. E2E (390x844, live): student taps tabs right to left; URL becomes `/mifgash/`, `/mifgash/my-bookings`, `/mifgash/profile`; the active tab has `aria-selected=true`; the first tab's boundingBox.x is greater than the last tab's (RTL).
3. E2E tutor: tabs are לוח מורה/זמינות/פרופיל; no חיפוש tab; a tutor opening `/mifgash/` is replaced to `/mifgash/dashboard` once the role loads.
4. E2E: on `tutor?id=`, `t?id=<short>` (redirects to tutor) and `book`, no `tablist` is visible; back returns to the tab you came from.
5. Profile tab: signed-out shows the login form (the same component as `/login`); signed-in shows the email plus the `navItems()` rows (הצטרפות כמורה / פרופיל המורה שלי, ניהול for admins) and התנתקות.
6. Every existing URL still loads directly (all `page.goto` calls in tests/e2e pass unchanged); `dist/` still contains index/my-bookings/dashboard/availability/login/tutor/t/book/admin/become-tutor `.html`, plus `profile.html`.
7. Native: `mifgash://login?code=` still lands on `/login` and signs in (`authCallback` unit test plus a manual dev-build check); the ios and android `expo export` builds succeed.
8. The tab bar sits above the bottom safe-area inset (screenshot on an iPhone-sized viewport; on web `env(safe-area-inset-bottom)` via the insets). `theme.test.ts` checks the contrast of the active and inactive tab label colours.
9. Screenshots `v6-tabs-student`, `v6-tabs-tutor`, `v6-tabs-profile-signed-out` are generated from fixtures.

## 3. Files
Route decision: the root `_layout.tsx` Stack = `(tabs)` + stack screens above it: `tutor`, `t`, `book`, `login`, `become-tutor`, `admin`. Groups add no URL segment, so every path, `/t?id=`, `/login` (magic-link target, `emailRedirectTo` is unchanged) and the static export's file names stay the same.
- `git mv` `src/app/{index,my-bookings,dashboard,availability}.tsx` -> `src/app/(tabs)/`. Fix the `back`: tab screens pass `back={null}` (availability loses `backTo('/dashboard')`). Remove `MyLessonsButton` from index.tsx (duplicates the tab).
- `src/app/(tabs)/_layout.tsx` (new): `<Tabs tabBar={TabBar} screenOptions={{headerShown:false, tabBarHideOnKeyboard:true}}>` with all 5 screens declared; options `href: null` for screens not in `tabItems()` for the current role (index+my-bookings hidden for tutors, dashboard+availability for others). One effect: when the role resolves to tutor and the pathname is `/`, `router.replace('/dashboard')` once per session (not during static render).
- `src/app/(tabs)/profile.tsx` (new, thin): the shell titled "פרופיל". Signed-out: `<LoginForm/>`. Loading: skeleton rows. Signed-in: an email card + `navItems()` link rows + התנתקות (the same rows as the menu, one source).
- `src/components/LoginForm.tsx` (new): the body of login.tsx extracted; login.tsx keeps the route + `useMagicLinkCallback`.
- `src/components/TabBar.tsx` (new): a custom bar from `tabItems()`. Row (RTL: first tab on the right on web and native), white glass `Glass tone="light"` + `shadow.float`, Ionicons outline/filled, `type.caption` labels, the active cell has a `primaryTint` pill behind the icon, a `primary` icon/label and a small `accent` dot; `paddingBottom: insets.bottom`; `role="tablist"`/`tab`, `aria-selected`, 44pt minimum targets; it navigates via `navigation.navigate(route.name)`; haptics as in PressableScale.
- `src/lib/nav.ts`: add `tabItems({signedIn, role, roleLoading})` -> `{name, label, icon}` | skeleton. `navItems()` drops the destinations now in the tabs (מורים, השיעורים שלי, לוח מורה, זמינות, התחברות) and keeps הצטרפות כמורה/הפרופיל שלי and ניהול; T-17 adds privacy/terms there.
- `src/components/NavMenu.tsx`: unchanged code; only the rows change (via nav.ts). It stays in the heroes for less-used items + sign-out.
- `src/components/theme.ts`: add `tabBar` tokens only if the existing colours don't suffice (prefer `primary`, `muted`, `primaryTint`, `accent`).
- `src/app/_layout.tsx`: declare `Stack.Screen name="(tabs)"` first (anchor), the others as above.
- `scripts/screenshots.mjs`: 3 new shots (the count in AGENTS.md becomes 16); AGENTS.md layout line: mention `(tabs)`.

## 4. Tests
- `tests/unit/nav.test.ts`: rewrite the `navItems` cases for the slimmer menu; add `tabItems` per state + unique keys.
- `tests/e2e/tabs.spec.mjs` (new): student + tutor switching, RTL order, hidden on tutor/t/book, tutor `/` -> dashboard, profile signed-out shows the login form. Selectors: `getByRole('tablist', {name:'ניווט ראשי'})`, `getByRole('tab', {name:'השיעורים שלי'})`.
- `tests/e2e/tutor-edit.spec.mjs:72`: the menu-placeholder test asserts the new rows (הפרופיל שלי, not לוח מורה); add the tab skeleton assertion.
- `tests/unit/theme.test.ts`: the tab label contrast pairs.

## 5. Verify
The full Definition of done in AGENTS.md (tsc, lint, `npm test`, `test:rls` (unchanged, must stay green), build:web, expo-doctor, ios/android prebuild + export, check-secrets + self-test), `npm run test:e2e`, the screenshots regenerated; `ls dist/*.html` compared before and after.

## 6. Risks / open questions
1. Tutor tabs: my-bookings is student-only (the lessons a tutor teaches live in the dashboard), so the plan uses לוח מורה / זמינות / פרופיל. Alternative if Gilad wants it: לוח מורה / השיעורים שלי / פרופיל. Needs Gilad's yes.
2. The tutor `/` -> `/dashboard` redirect also hits tutors following a shared site link to `/`; search stays reachable from the dashboard? (Proposal: a "חיפוש מורים" row in the menu for tutors.)
3. `router.dismissTo('/')`/`backTo('/')` from stack screens into `(tabs)` and web history: verify with e2e; static first render: the role is unknown, so the tab bar renders the signed-out set; a tutor sees skeleton cells until the role loads (hydration-safe).
4. Rebase: T-17 adds rows in nav.ts/NavMenu and T-19 changes the NavMenu animation; this plan touches only nav.ts lists + the test, so expect a small conflict in `navItems()`.

## 7. Decisions (coordinator, final)
- Tutor tabs stay לוח מורה / זמינות / פרופיל. Nothing is lost: for tutors the menu (navItems) additionally keeps "חיפוש מורים" (/) and "השיעורים שלי" (/my-bookings) rows, since those are no longer tabs for them. Students/signed-out keep only the less-used rows in the menu (הצטרפות כמורה, ניהול for admins; T-17 adds privacy/terms).
- Keep the one-time tutor "/" -> "/dashboard" replace, but only once per session and only on the initial landing (do not trap a tutor who navigates to search via the menu row).
- No RLS run needed (no DB change). E2E must use E2E_PORT=8123 and --workers=1.
