# PLAN: copy, RTL and small UI polish (backlog B-3, B-4, B-5, B-8, B-9, B-10, B-15 UI, B-20)

## Goal
Fix small copy, RTL and layout issues found in the Dec 13 audit (/workspace/devbot/mifgash-backlog.md) without changing behaviour or data contracts.

## Non-goals
No schema/RLS/migration changes (approval guard is another branch). No new features, no new dependencies. Do not touch account deletion (another branch adds it to the profile tab and privacy page: keep edits there minimal and local).

## Acceptance criteria
1. B-3: `activeFilterCount` in src/lib/domain.ts returns the number of chips shown under the search bar: subjects.length + levels.length + 1 for each of locality, domain, mode, day, maxPrice that is set. Check index.tsx's `activeChips` list and make the count equal its length (ideally derive one from the other). Unit test: 3 subjects -> 3; 2 subjects + mode -> 3; empty -> 0.
2. B-4: src/app/(tabs)/profile.tsx shows the whole signed-in email: allow it to wrap (no numberOfLines truncation; break long addresses, e.g. web `wordBreak: 'break-all'` via style where supported, keep `writingDirection: 'ltr'`).
3. B-5: `regionsLabel` in src/components/TutorCard.tsx wraps "+N" in an LTR isolate exactly like `pickSummary` in domain.ts (\u2066+N\u2069), so "מרכז +2" can never render as "מרכז 2+". Same for any other "+N" after Hebrew text in src (grep).
4. B-8: src/app/privacy.tsx sign-in line says the sign-in is a 6-digit code sent by email, no password (e.g. "התחברות: כתובת המייל שלך. ההתחברות היא בקוד בן 6 ספרות שנשלח למייל, בלי סיסמה. השליחה והאימות נעשים דרך Supabase Auth."). Do not mention in-app account deletion. Do not change the "עודכן לאחרונה" date logic unless it is a constant: if it is, leave it.
5. B-9: src/app/tutor.tsx details card: do not show the same information twice. For an online-only tutor (online && !in_person) drop the legacy "אזורים" row (it only says אונליין or a stale region); never show an "אונליין" badge when the "אופן לימוד" row already says אונליין or היברידי (keep "אצלי בבית" badge only when at_home). Result for an online-only tutor: רמות + אופן לימוד: אונליין, no badge.
6. B-10 (gendered copy): in UI text that refers to the user or a tutor use slash forms consistently: become-tutor subtitle "מלמד/ת? מצטרפים בכמה דקות" (keep the card title "מלמד/ת? הצטרפות כמורה" exactly as is), section titles "מה מלמדים"/"איפה מלמדים" -> "מה מלמדים" may stay (plural impersonal is fine) ; coverage text in domain.ts "מגיע עד X ק״מ מ..." -> "מגיע/ה עד X ק״מ מ..." (update unit tests and the comment in tutor.tsx). Grep src for other masculine-only references to a tutor/user in visible copy and convert to slash form only where clearly addressing/describing a person.
   Demo bios in scripts/seed-demo.mjs: gender-neutral, no person verb, e.g. `פרופיל הדגמה. שיעורי ${subjects joined with ' ו' / commas} בסבלנות ובגישה אישית.` (natural Hebrew joining: "מתמטיקה ופיזיקה", "היסטוריה, אזרחות ותנ"ך"). Make sure the seed updates bio for existing demo rows (it is idempotent and updates in place; confirm). Do not run the seed.
7. B-15 UI: in src/components/TutorCard.tsx the favorite heart sits in the same place on every card, including cards without a price (no absolute top-end overlay on the avatar). Keep the button outside the Link (web: no button inside anchor). Card height should not jump much.
8. B-20 family labels (src/app/family.tsx): use one term: the add-student field placeholder "שם התלמיד/ה" (not "שם הילד/ה") under "הוספת תלמיד/ה"; keep "הזמנת ילד/ה" button and its child-link field as is. Rename the solo button "הזמנת ההורה שלי (אני התלמיד/ה)" to "אני תלמיד/ה: הזמנת ההורה שלי".

## Files
src/lib/domain.ts, src/app/(tabs)/index.tsx (only if needed for B-3), src/app/(tabs)/profile.tsx, src/components/TutorCard.tsx, src/app/privacy.tsx, src/app/tutor.tsx, src/app/become-tutor.tsx, src/app/family.tsx, scripts/seed-demo.mjs, tests/unit/*.test.ts, tests/e2e/*.spec.mjs (only selectors that break from the copy changes).

## Verify
npx tsc --noEmit && npx expo lint && npm test && npm run build:web && npm run check-secrets
Grep tests/e2e for every string you changed and update selectors. Do NOT run test:rls, test:e2e, seed or db:apply (the coordinator does).
