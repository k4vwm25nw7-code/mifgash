Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
AFTER: 500-ux-walkthrough-fixes
TASK: REPORT ONLY - change no app code. Re-run the UX walkthrough as a first-time student on the live site https://mifgash-il.pages.dev (Playwright, iPhone width, fresh is_test user via existing e2e helpers/test OTP, clean up after; never touch "בדיקה בדיקה" or demo tutors). Cover every main student journey end to end. Note taps, confusing copy, dead ends, missing feedback, inconsistent UI.
IMPORTANT: the previous report got truncated. Write the FULL report in Hebrew to night-queue/reports/ux-student.md (committed, concise, max ~80 lines): top 10 friction points ranked by impact (screen, what happens, fix), then quick wins vs bigger changes. Also put the top 10 in the result. No security findings (public repo) - if any, write only "found a security issue, details withheld". No screenshots committed.


---
## Result (2026-12-17 20:54, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 19 min

e full report from what actually happens.The only bookable profile showed no times on the first service. I’ll check the other services before treating that as a dead end.הסיור המלא על האתר החי נשמר ב-`night-queue/reports/ux-student.md`. בלי שינוי בקוד האפליקציה. https://github.com/k4vwm25nw7-code/mifgash/pull/240 מוזג. בלי מיגרציה. `pr-checks` עבר (tsc, lint, `npm test` 695 עברו ו-0 נכשלו, secrets, build). Deploy to Cloudflare Pages על main הצליח (run 50130852900). בחיפוש הציבורי 13 מורי דמו ו«בדיקה בדיקה» בלבד. `cleanup:test-users` מחק 10 משתמשים ישנים. משתמש הסיור נמחק מיד אחריו.

## עשר נקודות החיכוך

1. **חיפוש** — 14 תוצאות, 13 מהן «(דמו)». «בדיקה בדיקה» אחרון, ובכל ארבעת השירותים שלו «אין כרגע מועדים פנויים». בשיעורים שלי כתוב שאפשר לקבוע בכמה הקשות. **תיקון:** על הכרטיס «אפשר לקבוע» או «דוגמה», ושעות פנויות אצל מי שאפשר להזמין.
2. **הפרופיל שאפשר להזמין** — באודות נשארו `___` במקום שנות ניסיון ותעודות. שני שירותים בשם «אימון אישי» (₪180 ו-₪100). בגיליון «נשלחת למורה» על מאמן. **תיקון:** אודות מלאה, שם נפרד לכל שירות, «למאמן» בספורט.
3. **פרופיל דמו** — תג «מורה לדוגמה» והפס «אי אפשר להזמין», ומעליהם חיוג ומייל. **תיקון:** בדוגמה בלי יצירת קשר, ומשפט על הכרטיס עצמו.
4. **עדכונים בווטסאפ** — הכרטיס יושב במועדפים ובשיעורים ריקים ומכסה את פס הטאבים. אחרי «לא עכשיו» «אישור עדכונים» נשאר בסיבוב. **תיקון:** פעם אחת, מתחת לתוכן. «לא עכשיו» סוגר מיד.
5. **המשפחה** — «השם שלי» ו«שם התלמיד» אותו ערך. הכפתורים נראים כבויים, והקישור הצבעוני הוא מחיקת החשבון. **תיקון:** שם אחד. הוספת משפחה כקישור. מחיקה רק מהפרופיל.
6. **סינון** — אין «תיכון». צ'יפ «מתמטיקה» נחתך. «תל אביב - יפו» מתהפך סביב המקף. בפס נשאר «מתי שנוח». **תיקון:** «תיכון», צ'יפים שלמים, שם יישוב בלי היפוך.
7. **כרטיס תוצאה** — סינון מתמטיקה מחזיר דמו שעל השורה כתוב מדעי המחשב, ו«החל מ-» נפרד מהסכום. **תיקון:** המקצוע שסונן ראשון, ומחיר בשורה אחת.
8. **התראה** — מתחת לתוצאה שהיא רק דמו מופיע «לעדכן כשמצטרף מורה». **תיקון:** לכתוב שאין כרגע מי שאפשר לקבוע אצלו.
9. **פרופיל אחרי השם** — השם שחובה להזין לא מופיע, רק «התחברת עם» ומזהה הכניסה שנשבר לשורה. **תיקון:** השם בראש המסך.
10. **«בעל מקצוע? הצטרפו»** — נחתך בשולי הגיליון הלבן. **תיקון:** שורה שלמה מתחת לחיפוש.

**מהיר:** «למאמן», «תיכון», צ'יפים שלמים, «לא עכשיו» שסוגר, בלי חיוג על דמו, מחיר בשורה אחת, השם בפרופיל. **גדול יותר:** שעות שאפשר לקבוע, הפרדת דוגמאות, אודות ושירותים בלי כפילות, משפחה עם שם אחד.

כבר נוח: כניסה ב-SMS, לב שחוזר לפרופיל ושומר, «סינון (3)» שתואם לצ'יפים, תשלום ישירות מול בעל המקצוע, יצירת קשר בלי מייל, ומחיקה רק אחרי «מחק».
