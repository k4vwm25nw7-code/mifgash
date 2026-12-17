Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: Fix the UX findings from the tutor and student walkthroughs (owner approved all). Keep the current look; use shared components; small focused changes; tests for new logic.
Copy/auth consistency (phone + SMS OTP is the only sign-in, email optional):
1. Every screen that promises "a code by email" (pro join screen, favorites/lessons signed-out screens, any other) must say the code comes by SMS. Remove leftover email-login wording everywhere (incl. tutor notifications settings).
2. "Sent for approval" screen: don't say "we sent you an email" to phone-only accounts; say they'll get an update (SMS/WhatsApp/email per their settings).
Tutor side:
3. Phone sign-up must ask for a name (required) before continuing; a pro must not be able to approve/accept a client with no name (show name or a clear fallback).
4. Pro wizard: remove unneeded fields, make working hours visible (not hidden under "הבא"), and the profile preview shows the main service's real price instead of "מ-₪50".
5. Solo pros don't see the family screen; remove the student-only tool from the pro notifications screen.
6. Add a clear entry point on the home screen for professionals to join (e.g. a small link/card "בעל מקצוע? הצטרפו", copy without slash forms).
Student side:
7. The "WhatsApp updates" card must not appear above "השיעור נקבע!" or above the lessons list; show it once in a calm spot (e.g. after the confirmation, dismissible).
8. Heart while signed out: after sign-in, save the favorite and return the user to that profile.
9. Show "העברה" and "ביטול" on the upcoming lesson card.
10. Filters: make filtering discoverable (visible entry) and fix the badge count to equal the number of active filters/chips.
11. Family screen right after sign-up: skip or make it clearly optional for someone booking for themselves.
12. Move contact details higher on the tutor profile; label "וואטסאפ" consistently.
13. Demo data: in the bookable demo profile remove empty lines in "about" and the duplicate "אימון אישי" service (test/demo data only; no real user data).
Tests + pr-checks green, merge, apply any migration at merge, confirm deploy. Result: short Hebrew list of what changed.


---
## Result (2026-12-17 20:33, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 31 min

I'll start from the walkthrough brief and the current screens so the UX fixes stay small and match the existing look.The walkthroughs name thirteen fixes. I’ll map each one to the current screens before changing copy or layout.The walkthrough items are clear. I’ll change the copy and the small screen flows, and I’ll check the live demo profile for the empty about lines and the duplicate service.The empty about text and the duplicate service are on the protected real profile, so that row stays as it is. I’ll apply the screen fixes around it.A child who leaves lands on the compact “booking for myself” screen, which hid the only-member delete link. I’ll put that link back on the compact screen.Family tests passed. I’ll review the full diff, then commit and open the PR.The family spec is green and the diff looks consistent. I’ll commit and open the pull request.התיקונים מהסיור עלו ל-main. https://github.com/k4vwm25nw7-code/mifgash/pull/239 מוזג. בלי מיגרציה. `pr-checks` עבר, ו-Deploy to Cloudflare Pages על main הסתיים בהצלחה (run 50126911718).

בדיקות: `tsc` ו-`expo lint` עברו, `npm test` 695 עברו ו-0 נכשלו. Playwright: `whatsapp-login`, `favorites` ו-`fitness` עברו, ואחרי תיקון המסך המשפחתי `family` עבר 5/5. החיפוש הציבורי מציג 13 מורי דמו ואת «בדיקה בדיקה» בלבד. `cleanup:test-users` מחק 0 משתמשים.

מה השתנה:
- הקוד מגיע ב-SMS, וחשבון בלי מייל לא נאמר לו שנשלח מייל.
- הרשמה בטלפון דורשת שם, ובקשה בלי שם מוצגת כ«ממתין לשם» ואי אפשר לאשר אותה מהלוח.
- באשף: שעות גלויות, כרטיסייה רק כשמוסיפים, והתצוגה המקדימה מראה את מחיר השירות הראשי.
- בעל מקצוע לבד לא רואה את מסך המשפחה, וכלי ההתראות של תלמידים ירד ממסך העדכונים שלו.
- במסך הבית יש «בעל מקצוע? הצטרפו».
- כרטיס הוואטסאפ ירד מתחת לאישור ולרשימת השיעורים.
- לב בלי התחברות נשמר אחרי הכניסה וחוזר לפרופיל.
- «העברה» ו«ביטול» גלויים על שיעור קרוב.
- «סינון» תמיד גלוי, והמספר שווה למספר הצ׳יפים.
- אחרי הרשמה, מי שקובע לעצמו רואה «השיעור בשבילי», והוספת משפחה היא רשות.
- פרטי הקשר עלו בפרופיל, והכפתור הוא «וואטסאפ».

פתוח: השורות הריקות ב«אודות» ושירות «אימון אישי» הכפול שייכים לפרופיל המוגן `502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`, ולכן לא נגעתי בו. 13 מורי הדמו כבר נקיים. חסימת האישור בלי שם היא במסך בלבד, כדי לא לשנות הרשאות קיימות.
