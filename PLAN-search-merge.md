# PLAN: one search area + tutor join from the profile tab

## Goal
(1) "Join as a tutor" is entered from the profile tab. (2) The search tab has ONE search area instead of two overlapping ones.

## Non-goals
No schema, auth, RLS or API changes. No change to the join flow itself (/become-tutor, /join family invite, /login?next=). No new dependency. No change to tutor-role navigation (tutors keep "פרופיל המורה שלי"; dashboard/availability empty-state buttons to /become-tutor stay).

## Acceptance criteria
1. Search tab (src/app/(tabs)/index.tsx): hero keeps the headline and has exactly ONE search pill + ONE round filter button with the active-count badge. Both open the FilterSheet. Pill shows the short summary (what / where / when) as today.
2. The old body locality row (LocalityFilter), the domain Segmented, and the quick chips row (היום + quick subjects) are removed from the page. Dead code (quickSubjects, QUICK_SUBJECTS, DOMAIN_SEGMENTS, unused imports/styles, Segmented component if unused elsewhere) is deleted.
3. Directly under the hero, ONE row (horizontal scroll, RTL) shows only the ACTIVE filters as removable chips (each shows label + ✕, accessibilityLabel "הסרת הסינון <label>"): locality (label e.g. "ת"א-יפו" style = the locality name, or "היישוב שלי" while loading), domain, day, each chosen subject, each chosen level, mode, max price. Plus "ניקוי הכל" at the row start when anything is active. The row renders nothing when no filter is active.
4. Locality and domain are chosen only inside the FilterSheet (already there: LocalityFilter at top, domain section). No duplicated controls on the page. Locality radius (RadiusSlider / existing behaviour in the sheet or picker) stays reachable; multi-select OR/AND logic for subjects/levels unchanged; day, mode, price unchanged.
5. activeFilterCount includes the locality, so the badge equals the number of filter dimensions shown as chips. The sheet's "ניקוי" clears everything including the remembered locality (same as "ניקוי הכל" on the page: it calls saveStudentLocality(null)); add an onClearAll prop to FilterSheet for that. Empty-state copy still makes sense (locality empty-state vs generic).
6. Results count "נמצאו N מורים" and the tutor cards stay. Page is shorter: HERO_HEIGHT reduced so headline + pill fit with even gaps at 390px (tune by looking at a screenshot).
7. Profile tab (src/app/(tabs)/profile.tsx): signed-out users see, below the login form, a card/row "מלמד/ת? הצטרפות כמורה" (with a one-line hint) that goes to /become-tutor (which already asks to sign in and then continues; verify the /login?next=/become-tutor round trip works). Signed-in non-tutors (student, admin) see the same card prominently ABOVE the list of rows. Tutors do not see it (they keep "פרופיל המורה שלי").
8. navItems in src/lib/nav.ts no longer offers "הצטרפות כמורה" (signed out: no join link; student/admin: none). The menu (NavMenu) must still render fine when it has no role links (signed out). Update tests/unit/nav.test.ts.
9. Deep links /become-tutor and /join?token= keep working.
10. E2E specs updated for these areas: tests/e2e/browse.spec.mjs (if exists; otherwise wherever browse is tested), tabs.spec.mjs, booking.spec.mjs, tutor-edit.spec.mjs, favorites.spec.mjs, locality.spec.mjs, family.spec.mjs as needed. Add one assertion per case: join entry on profile tab signed out and signed in as student; the active-chips row appears with 2-3 filters and each chip removes its filter; "ניקוי הכל" empties the row.

## Files
src/app/(tabs)/index.tsx, src/components/FilterSheet.tsx, src/app/(tabs)/profile.tsx, src/lib/nav.ts, src/components/NavMenu.tsx (only if needed), possibly a small new component for the join card, src/components/Segmented.tsx (delete only if unused), tests/unit/*.test.ts (nav, any filter-count test), tests/e2e/*.spec.mjs. AGENTS.md: update the tabs sentence if it mentions the menu join link or the search layout.

## Verify
npx tsc --noEmit && npx expo lint && npm test && npm run build:web
Then E2E with one worker on port 8081-free setup (see playwright.config.ts; the writer must use its own port, NOT 8081/8099/3000/3217/8147/8148/8149/8213/8231): npx playwright test tests/e2e/browse.spec.mjs tests/e2e/tabs.spec.mjs ... --workers=1. Do NOT run test:rls. Live Supabase auth is rate-limited (30 per 5 min per IP): run specs one file at a time. Test users must be cleaned up.
E2E_PORT=8420 env var selects the port.
