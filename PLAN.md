# Menu, dashboard and avatar fixes + E2E suite (plan)

**Goal:** fix six small bugs/changes and add a Playwright E2E suite that runs against the live project with self-cleaning throwaway users.
**Non-goals:** schema, RLS, storage policy or migration changes; new features beyond the list.

## Acceptance criteria
1. [ ] NavMenu: while `roleLoading`, role-dependent rows render as neutral skeleton rows (no student-only labels such as "הצטרפות כמורה"); pure item logic in `src/lib/nav.ts` with a unit test written first.
2. [ ] Dashboard: a failed tutor-profile load shows an ErrorState with retry and a CTA to the profile form; a missing profile keeps the EmptyState + CTA. A refetch failure after a successful action shows "the update succeeded, refresh failed" copy, not "update failed".
3. [ ] `uploadAvatar`: if the `tutors.photo_url` update fails after a first upload, the new object is removed (owner-only policies unchanged); if a photo existed, the object path stays stable and is not deleted. Unit test on the pure decision.
4. [ ] FilterSheet with domain "הכל": levels grouped under "לימודים" / "מוזיקה" subheadings (verified in E2E).
5. [ ] Group helpers (`valuesIn`/`replaceGroup`, `withDomain`'s list check) live in `domain.ts` only; become-tutor and FilterSheet import them; unit tests.
6. [ ] Browse hero headline is exactly "מוצאים מורה פרטי. בקליק.", the subtitle is gone, spacing rebalanced, wraps well at 390px.
7. [ ] ContactBlock renders real links (tel:/mailto:/https://wa.me/) so the browser and E2E see hrefs.
8. [ ] `@playwright/test` devDependency (reason: E2E), system Chrome `/usr/bin/google-chrome`, `playwright.config.ts`, tests in `tests/e2e/`, `npm run test:e2e` builds, serves `dist` on :8081 (`/mifgash/<route>` -> `<route>.html`), headless 390x844.
9. [ ] Users `test-e2e-<random>@example.com` via the admin client, minimum count, reused; 429 retry with backoff; sessions injected into localStorage; global teardown deletes bookings, lesson types, rules, tutors, avatars, users even on failure; demo tutors untouched.
10. [ ] Flows a–i covered (browse, filters count, demo contacts, booking request, tutor approves, student sees confirmed then cancels, photo upload + contacts save, music tutor, admin approves pending tutor). Runs < 3 min.
11. [ ] README "E2E tests" section; AGENTS.md commands list `npm run test:e2e`.
12. [ ] Green: `npx tsc --noEmit`, `npm test`, `npx expo lint`, `npm run build:web`, `npm run check-secrets`, `npm run test:e2e`. Not run here: `test:rls`.

## Verify
```bash
npx tsc --noEmit && npm test && npx expo lint && npm run build:web && npm run check-secrets && npm run test:e2e
```
