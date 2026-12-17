Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: REPORT ONLY - change no app code. UX walkthrough as a real tutor, judging how convenient the path through the app is.
Use the live site https://mifgash-il.pages.dev with Playwright at iPhone width, signing up/in with a fresh is_test tutor test user (use the existing e2e helpers and test-OTP mechanism; clean the user up at the end; never touch the "בדיקה בדיקה" profile or demo tutors). Walk every main tutor journey end to end like a first-time user: sign up as a professional, build the profile (photo, subjects, prices, area/radius, availability, payment method optional), pending-approval state, receiving a student contact/booking, managing lessons and regular students, rescheduling/cancelling, share page, notifications settings, account settings.
For each step count taps, note confusing copy, dead ends, missing feedback, slow or janky moments, inconsistent UI, anything that would make a real tutor give up. Screenshots only in the temp folder (do not commit).
Output (append to the result, in Hebrew, concise): top 10 friction points ranked by impact, each with screen, what happens, and a concrete fix suggestion; then quick wins vs bigger changes. No security findings in the result (the repo is public) - if you find one, write only "found a security issue, details withheld".


---
## Result (2026-12-17 19:33, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 16 min

שם». בהרשמה בטלפון לא שואלים שם, ופרופיל המשפחה נוצר כך. המאמן מאשר אדם בלי שם. **תיקון:** אחרי הקוד, שדה שם חובה לפני שאפשר לשלוח בקשה. עד אז להציג «ממתין לשם» ולא לאשר בלי שם.

5. **מסך ההצטרפות לפני התחברות.** כתוב «נשלח אליך קוד התחברות במייל, בלי סיסמה». המסך הבא הוא «קוד ב-SMS». **תיקון:** אותו משפט כמו במסך הכניסה: קוד ב-SMS, בלי סיסמה.

6. **אשף, צעד 3 וצעד 4.** לכל שירות יש מחיר ועוד שני שדות כרטיסייה, ומתחתיהם טופס שירות חדש. «שעות פעילות» נמצאות מתחת לכפתור «הבא», והבוקר כבר נבחר בלי שהמאמן רואה את זה. בתצוגה המקדימה המחיר הוא «מ-₪50 ל-30 דק׳» (שיחת היכרות), גם אחרי שמחיר האימון האישי שונה ל-190. **תיקון:** כרטיסייה מאחורי «הוספת כרטיסייה». שעות גלויות בלי גלילה. בתצוגה המקדימה להראות את השירות העיקרי, ואת «החל מ-» רק כשורה שנייה.

7. **«נשלח לאישור».** «אחרי האישור הוא יופיע בחיפוש, ונשלח לך מייל.» לחשבון טלפון אין מייל, אז המייל לא יישלח. **תיקון:** אם אין מייל, «נעדכן אותך באפליקציה» וכפתור «הוספת מייל». את ה-QR ושליחת הוואטסאפ להשאיר גם בלוח הניהול, לא רק במסך הזה.

8. **פרופיל, התראות.** «ההתראות שלי» ריק ומסביר איך ליצור התראה על בעלי מקצוע חדשים. זה כלי של לקוח. עדכוני שיעורים הם המתג «קבלת עדכונים בווטסאפ» והסיכום השבועי, שניהם כבויים כברירת מחדל, והפסקה על הסיכום ארוכה. «הוספת מייל» מבטיחה «אפשר להתחבר גם בקוד במייל», ומסך הכניסה הוא טלפון בלבד. במחיקת חשבון עדיין כתוב שההתחברות היא במייל. **תיקון:** למאמן לקרוא לאזור «עדכונים על שיעורים» ולהסתיר התראות חיפוש. במשפט המייל לכתוב שהוא ליצירת קשר ולעדכונים. במחיקה לכתוב «הטלפון והחשבון».

9. **המשפחה.** מאמן יחיד רואה «שם התלמיד», «הזמנת ההורים שלי» ו«יציאה מהמשפחה» שלא עובדת כי זה החשבון היחיד. זה מסך של הורה, לא של סטודיו. **תיקון:** כל עוד אין בן משפחה נוסף, להחליף את המסך בשורה אחת: «חשבון אישי» ועריכת השם.

10. **בית.** אין כניסה ל«אני בעל מקצוע» במסך החיפוש. מגיעים רק דרך טאב הפרופיל. הטעינה מציגה שלדים ואז את הרשימה תוך כשתי שניות, והשליחה לאישור לקחה כארבע שניות בלי הסבר מה נשמר. **תיקון:** קישור «הצטרפות בעלי מקצוע» בכותרת הבית. בזמן השליחה טקסט «שומרים פרופיל, שירותים ושעות».

מה שכן זרם חלק: בחירת היישוב והרדיוס (15 ק״מ, «מגיע ל-56 יישובים»), סיכום הזמינות («א׳–ה׳ 06:00–10:00»), הסיכום השבועי, וכרטיס תלמיד קבוע עם שיעור, הערה ושליחת קישור.

## תיקונים קצרים מול שינוי גדול

**קצר:** לתקן את משפטי המייל, להפנות את כרטיס ההצטרפות לאשף, להעלות את הבקשות הממתינות לראש הלוח, לקפוץ לשיעור שאושר, לקפל את שדות הכרטיסייה, ולהחזיר QR ושליחה בוואטסאפ לתיבת הקישור בלוח.

**גדול:** אשף אחד במקום שני מסלולי הצטרפות, שם לקוח לפני הבקשה הראשונה, ויומן שנפתח על השיעור הקרוב ועל שעות העבודה בפועל.
