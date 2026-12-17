Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: REPORT ONLY - change no app code. UX walkthrough as a real student, judging how convenient the path through the app is.
Use the live site https://mifgash-il.pages.dev with Playwright at iPhone width, signing up/in with a fresh is_test student test user (use the existing e2e helpers and test-OTP mechanism; clean the user up at the end; never touch the "בדיקה בדיקה" profile or demo tutors). Walk every main student journey end to end like a first-time user: first open, search and filter by subject/area/level, compare professionals, open a profile, favorite, contact/book a lesson, manage upcoming lessons, reschedule/cancel, family accounts, notifications settings, account settings.
For each step count taps, note confusing copy, dead ends, missing feedback, slow or janky moments, inconsistent UI, anything that would make a real student give up. Screenshots only in the temp folder (do not commit).
Output (append to the result, in Hebrew, concise): top 10 friction points ranked by impact, each with screen, what happens, and a concrete fix suggestion; then quick wins vs bigger changes. No security findings in the result (the repo is public) - if you find one, write only "found a security issue, details withheld".


---
## Result (2026-12-17 19:38, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 20 min

 על הכרטיס, בלי מחיר שנראה כמו הצעה.

3. **הפרופיל היחיד שאפשר להזמין** — באודות נשארו קווים תחתונים במקום שנות ניסיון ותעודות. יש שני שירותים באותו שם ("אימון אישי") במחירים שונים. **תיקון:** לא לפרסם טיוטה עם חלקים ריקים, ולא שני שירותים באותו שם.

4. **מועדפים והשיעורים שלי, לפני כניסה** — לחיצה אחת מגיעה למסך ריק שאומר "נשלח אליך קוד התחברות במייל". מסך הכניסה עצמו הוא רק SMS: נייד, שליחה, 6 ספרות, התחברות (4 לחיצות), וזה עובד. **תיקון:** אותו משפט בשני המסכים: "קוד ב-SMS, בלי סיסמה."

5. **אחרי הזמנה, וגם בפרופיל ובמשפחה** — "השיעור נקבע!" מופיע מתחת לכרטיס "עדכונים בווטסאפ" עם אישור / לא עכשיו. אותו כרטיס יושב מעל רשימת השיעורים ומעל עריכת המשפחה. **תיקון:** לשאול פעם אחת אחרי שהמסך שהמשתמש בא אליו כבר נראה, לא מעליו.

6. **הסינון** — התחום, המקצוע והשלב מקופלים בתוך גיליון אחד. אחרי הסינון התג על החיפוש מראה 5, ומתחתיו רק שני צ'יפים שאפשר להסיר (היישוב והשלב). **תיקון:** מקצוע, יישוב ושלב כצ'יפים במסך הבית. המספר על הכפתור סופר רק מה שאפשר להוריד מהמסך.

7. **המשפחה, מיד אחרי הרשמה** — החשבון הוא "הורה (אני)", שם התלמיד ריק, ויש גם "הזמנת הורה" וגם "הזמנת ההורים שלי". אי אפשר לצאת מהמשפחה. הקישור היחיד הוא מחיקת החשבון. שמירת שם בלי הודעה שהצליח. **תיקון:** מסך ראשון קצר, "השיעור בשבילי", עם שם אחד. הוספת ילד והזמנת הורה רק אחר כך.

8. **לב על כרטיס, בלי חשבון** — הלב פותח את טאב הפרופיל (מסך הכניסה) ולא שומר. אחרי הכניסה לא חוזרים לאיש שרצית לשמור. **תיקון:** כניסה שחוזרת לאותו פרופיל, ואז השמירה מתבצעת.

9. **השיעורים שלי, אחרי קביעה** — השיעור מופיע כ"מאושר", עם השעה, "שיעור היום" ו"הוספה ליומן". העברה וביטול לא על הכרטיס הסגור, והמסך עדיין מציג שלדים מתחת לשאלת הוואטסאפ. **תיקון:** "העברה" ו"ביטול" על כרטיס השיעור הקרוב, בלי לחיצה נוספת ובלי כרטיס מעליהם.

10. **תחתית פרופיל, וגם הגדרות** — יצירת קשר (טלפון, מייל, "ווטסאפ") נמצאת אחרי אודות, שירותים ופרטים, והפס הקבוע מכסה את סוף המסך. באתר אין מתג לתזכורות שיעור. המתג היחיד הוא וואטסאפ, והוא כבוי. **תיקון:** שורת קשר מתחת לשם, הכיתוב "וואטסאפ", ובפרופיל משפט אחד: התזכורות נשארות באפליקציה עד שמפעילים וואטסאפ.

## מה לתקן קודם, ומה גדול יותר

**מהיר:** משפט ה-SMS במסכי הריק, "וואטסאפ" בכפתור, הלב שמחזיר לפרופיל, התג "5" שמתאים לצ'יפים, "(דמו)" כתג על הכרטיס, והעברה/ביטול על השיעור הקרוב.

**גדול יותר:** להפריד דוגמאות מאנשים שאפשר לקבוע אצלם, להוריד את הסינון למסך הבית, לפשט את המשפחה למי שמזמין לעצמו, ולהחליף את טקסט האודות עם הקווים הריקים לפני שמזמינים אליו.

מה שכבר נוח: רשת השעות ברורה, אחרי הקביעה יש "הוספה ליומן", בשירותים כתוב שהתשלום ישירות מול בעל המקצוע, וטופס יצירת הקשר לא דורש מייל.
