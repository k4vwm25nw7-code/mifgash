# Fitness category (phase 1)

Source: `mifgash-proposals/recurring-proposal.md`, section 4, phase 1 only.

## Goal

Personal trainers, pilates and yoga instructors can join Mifgash in a few minutes and clients can find them:
a third category "כושר" next to לימודים and מוזיקה, a category row on the home screen with a `/?c=fitness`
deep link, "where" and "available this week" quick filters, a services list with a book button per service
on the pro page, and a 4-step join wizard with category templates, an automatic bio draft, a share link,
a WhatsApp message and a QR code.

## Non-goals (phase 2/3 or later)

- Gender filter, packages, license field, `care` category, categories in a DB table.
- "Send link" button on `tutor-student`, "available this week" line on `TutorCard`.
- Long-press on "פנוי השבוע" for morning/afternoon/evening; hiding chips with no results; the "גם אונליין" empty-state hint.
- Renaming `tutors` or changing the booking engine (`computeSlots`, `free_slots_at`, `LESSON_MINUTES` 30-180, price > 0).
  So the template "שיחת היכרות" is 30 minutes and has a price (editable), not 15 minutes free.
- The DB default student profile name `תלמיד/ה` (written by `handle_new_user` and several functions; not trivial to change).
- Rebuilding `become-tutor`: it stays the edit form (it gains the fitness group so fitness pros can edit).

## Acceptance criteria

1. `domain.ts`: `DOMAINS` has `fitness: 'כושר'`; `FITNESS_SUBJECTS` (אימון כוח, אימון פונקציונלי, ירידה במשקל, ריצה,
   פילאטיס, יוגה, שיקום אחרי פציעה) and `FITNESS_LEVELS` (מתחילים, ממשיכים, גיל הזהב, אחרי לידה); `subjectsOf`,
   `levelsOf`, `tutorDomains` and `subjectLevelError` handle three domains, and a level shared by two domains
   (מתחילים, ממשיכים in music and fitness) is valid for either.
2. `CATEGORY_TEMPLATES` in `domain.ts`, per domain: terms (pro, pros, session, sessions), service drafts
   (fitness: אימון אישי 60 דק׳, אימון זוגי 60 דק׳, שיחת היכרות 30 דק׳), weekly hour presets (fitness: בקרים
   א׳-ה׳ 06:00-10:00, ערבים א׳-ה׳ 17:00-21:00) and a bio draft builder; `domainTerms` picks the terms of a
   single-domain tutor. Every template service uses `LESSON_MINUTES` and a positive price; every preset is on the
   15-minute grid inside 06:00-24:00. Unit tested.
3. Home: a category row (הכול, לימודים, מוזיקה, כושר) above the results; `/?c=fitness` (also `academic`, `music`)
   opens with that category; unknown values are ignored. The headline and the result count use the category's terms.
4. Home quick chips: "פנוי השבוע" (tutors with a free slot in the next 7 Israel days, via RPC
   `tutors_available_week()`), and "where": אונליין / פרונטלי / אצל המאמן (or אצל המורה) mapping to `mode`
   `online` / `in_person` / `at_home`. Week and day are mutually exclusive. Both count in `activeFilterCount`
   and show as removable applied chips; the filter sheet has the same `at_home` option and the fitness tile.
5. `tutorQueryFilters` maps `mode: 'at_home'` to `at_home = true` (plus coverage of the locality when one is set).
   Saved alerts accept `domain = 'fitness'`, fitness subjects and levels and `mode = 'at_home'`, and
   `tutor_alert_matches` honours them.
6. Pro page: a "שירותים" section lists every lesson type (name, minutes, price) with a "לקביעה" button that opens
   the booking sheet on that service; buttons follow the CTA rule (approved, not demo, has a service). A fitness pro's CTA reads
   "הזמנת אימון".
7. `/become-pro`: a 4-step wizard (מה / איפה / שירותים ושעות / תמונה וקשר) for logged-in users without a tutor row
   (others go to `/become-tutor`, signed-out users get the sign-in prompt). Step 1 category and subjects/levels;
   step 2 `LocalityCoverage` (with category wording); step 3 template services (edit price, remove) and hour presets; step 4 name, photo,
   phone or email (`tutorContactError`), optional WhatsApp, bio prefilled from the template. No payment method is
   asked or required. A preview "כך הלקוחות רואים אותך" precedes "שליחה לאישור". Submitting creates the tutor
   row, empty `tutor_private`, the services and the weekly hours; a retry after a partial failure does not
   duplicate services or hours.
8. After submit: the short link `/t?id=`, copy/share buttons, a WhatsApp share link with a ready message, and a QR
   code of the link rendered as SVG built in code (`src/lib/qr.ts`, import-free, no new dependency), downloadable
   on web. `become-tutor` (new user, no row yet) links to the wizard.
9. Migration `0053_fitness_category.sql`: extends `tutors_subjects_check`, `tutors_levels_check` and the
   `tutor_alerts` checks (domain, subjects, levels, mode), redefines `tutor_alert_matches`, adds
   `tutors_available_week()` (security invoker over `tutors_available_on`, execute for anon and authenticated
   only). RLS tests: fitness vocabulary accepted / garbage rejected, the RPC works for anon and finds a tutor
   free on day 6 but not one with no hours, alerts with fitness / at_home insert and match.
10. Copy: Hebrew, no slash gender forms in new copy, fitness terms (אימון, מאמן) where the category is known;
    no vendor names in privacy/terms (unchanged).

## Files

- `src/lib/domain.ts`, `src/lib/qr.ts` (new), `src/lib/tutorAlerts.ts`, `src/lib/api.ts`
- `src/app/(tabs)/index.tsx`, `src/components/FilterSheet.tsx`, `src/components/Icon.tsx` + icon font
  (`barbell-outline`), `scripts/build-icon-font.mjs`
- `src/app/tutor.tsx`, `src/app/become-pro.tsx` (new), `src/components/QrCode.tsx` (new),
  `src/app/become-tutor.tsx`, `src/app/_layout.tsx`
- `supabase/migrations/0053_fitness_category.sql`
- `tests/unit/fitness.test.ts`, `tests/unit/qr.test.ts`, `tests/rls/rls.test.mjs`, `tests/e2e/fitness.spec.mjs`
- `AGENTS.md`

## Verification

```bash
npm run typecheck && npm run lint && npm test && npm run build:web
npm run db:apply            # after review; a second run applies nothing
npm run test:rls
E2E_PORT=<free> npx playwright test tests/e2e/fitness.spec.mjs tests/e2e/browse.spec.mjs --workers=1
npm run cleanup:test-users -- --dry-run
npm run check-secrets
```
