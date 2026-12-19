# חומרי רישום לחנויות

נבדק מול הקוד ומול `src/app/privacy.tsx` ב-18 בדצמבר 2026, אחרי הסרת חשבונות המשפחה (כל התחברות היא משתמש רגיל אחד). הבלוקים בתוך `text` מיועדים להדבקה. אין בהם שמות ספקים, אין צורות עם לוכסן (כמו צירוף מגדרי), ואין קודים או סיסמאות.

שם על מסך הבית הוא «Comen» (`locales/he.json`). שם החנות ארוך יותר, ורק אותו מדביקים בטופס.

התשלום על מפגש מתבצע ישירות מול בעל המקצוע, מחוץ לאפליקציה. אין חובה להגדיר אמצעי תשלום, ואין עיבוד תשלום באפליקציה.

## שם בחנות

עד 30 תווים. App Store ו-Play.

```text
Comen – מורים פרטיים
```

20 תווים.

## כותרת משנה

App Store בלבד. עד 30 תווים. לא חוזרת על שם החנות.

```text
לימודים, מוזיקה וספורט
```

22 תווים.

## תיאור קצר

Play בלבד. עד 80 תווים.

```text
מוצאים מורה או מאמן לפי מקצוע ויישוב, וקובעים מפגש בזמן הפנוי.
```

62 תווים.

## תיאור מלא

App Store ו-Play. עד 4000 תווים.

```text
Comen מחברת בין תלמידים והורים לבין מורים פרטיים ומאמנים, ללימודים, למוזיקה ולספורט. הממשק בעברית, מימין לשמאל.

חיפוש
• לפי תחום, מקצוע, רמה, אופן המפגש, מחיר ויישוב מתוך רשימה.
• אופן המפגש: אונליין, פרונטלי, או אצל בעל המקצוע.
• סינון לפי יום עם שעה פנויה.
• שמירה למועדפים, והתראה כשמצטרף מישהו שמתאים לחיפוש.

קביעת מפגש
• בפרופיל שאושר: תיאור, מקצועות, מחירים, שעות ופרטי קשר שפורסמו.
• בוחרים סוג מפגש, יום ושעה פנויה. שעה תפוסה לא מוצעת.
• במסך «השיעורים שלי» רואים כל מפגש, ומבטלים או מעבירים מועד עד חלון הביטול של בעל המקצוע.
• חיבור אופציונלי ליומן בגרסת הדפדפן: כל מפגש שאושר נוסף אליו אוטומטית.

לבעלי המקצוע
• יומן לאישור בקשות, לדחייה, לביטול ולהעברת מועד.
• רשימה פרטית של תלמידים קבועים, מפגשים שבועיים והערות.
• סיכום שבועי של המפגשים והשעות הפנויות.

עדכונים
• תזכורת במכשיר, למי שאישר התראות.
• עדכוני מפגש נשלחים בהודעה למספר הטלפון המאומת רק אחרי אישור, ואפשר לכבות זאת בפרופיל. בלי אישור הם נשלחים במייל, אם הוסיפו מייל, או מופיעים באפליקציה.

אחרי המפגש
• דירוג קצר, עם השם הפרטי בלבד.
• אפשר לדווח על פרופיל, על ביקורת או על הודעה, ולחסום פרופיל.

תשלום
התשלום מתבצע ישירות מול בעל המקצוע, מחוץ לאפליקציה. אין עיבוד תשלום באפליקציה, ואין חובה להגדיר אמצעי תשלום.

בלי פרסומות ובלי מעקב. היישוב נבחר מרשימה, בלי גישה למיקום המכשיר. ההתחברות בקוד חד-פעמי, בלי סיסמה. מחיקת החשבון זמינה מתוך האפליקציה.
```

## מילות מפתח

App Store בלבד. עד 100 תווים, מופרדות בפסיק בלי רווח אחריו. בלי מילים שכבר בשם החנות, חוץ מצירופים של מורה ושיעור פרטיים. ל-Play אין שדה מילות מפתח; שם נשענים על התיאור.

```text
מורה פרטי,שיעור פרטי,מאמן,לימודים,מוזיקה,ספורט,בגרות,אונליין,הורים,יומן,חינוך,פרונטלי
```

85 תווים.

## קטגוריה

| חנות | ראשית | משנית |
| --- | --- | --- |
| App Store | Education | Lifestyle |
| Play | Education | אין |

קטגוריית הילדים ו-Health & Fitness לא מתאימות: ספורט ב־Comen הוא קביעת אימון. ראיה: `src/lib/domain.ts` (תחומים academic, music, fitness), `app.json` (אין הרשאת בריאות).

## כתובות לטופס

| שדה | נתיב |
| --- | --- |
| מדיניות פרטיות | `/privacy` |
| תנאי שימוש | `/terms` |
| תמיכה | `/contact` |
| מחיקת חשבון (Play) | `/delete-account` |
| שיווק | `/` |

מצב הכתובות ב-18 בדצמבר 2026: כל ארבעת הנתיבים נטענים עם HTTP 200 ועם אותה גרסה גם ב-`https://mifgash-il.pages.dev` וגם ב-`https://comen-il.pages.dev`. הגרסה שעדיין רצה באוויר מקשרת ל-`https://mifgash-il.pages.dev`. PR #300 מוזג ב-18 בדצמבר 2026, ומהפריסה הבאה הקישורים בתוך האפליקציה מצביעים על `https://comen-il.pages.dev` (`src/lib/config.ts`, `PUBLIC_WEB_URL`; `app.json`, associated domains). ההפניה מ-mifgash-il ל-comen-il מחכה לאימות המיתוג של Google ב-19 בדצמבר 2026 בשעה 18:48 שעון ישראל; עד אז mifgash-il ממשיך להגיש את האפליקציה עצמה (`.github/workflows/deploy.yml`).

בטופס החנות מדביקים את `https://comen-il.pages.dev` עם הנתיב: זו הכתובת שנשארת, והיא כבר נטענת. אחרי ההפניה גם הכתובת הישנה תמשיך להגיע לאותו דף.

`/delete-account` הוא דף ציבורי: בלי התחברות הוא מסביר איך מוחקים ומה נמחק, ומפנה ליצירת קשר. ראיה: `src/app/delete-account.tsx`, `src/app/privacy.tsx`, `src/app/terms.tsx`, `src/lib/contact.ts`.

## שאלון גיל, App Store

לפי קטגוריות השאלון המעודכן (בקרות, יכולות, נושאים בוגרים, רפואה, מיניות, אלימות, פעילויות מזל, ורשת חברתית). «אין» = None. יכולות ובקרות הן כן או לא.

דירוג שהשאלון אמור לחשב, בלי להעלות אותו ידנית: 4+ גלובלי, A6 בברזיל (בגלל תוכן משתמשים), All בקוריאה, 00+ בווייטנאם, ו-4+ במערכות שלפני גרסה 26. אין בקוד גיל מינימום, ולכן לא מגדירים דירוג גבוה יותר מהמחושב. לא מסמנים Made for Kids.

| נושא | תשובה | ראיה |
| --- | --- | --- |
| Parental Controls | לא | אין בקרת הורים, סינון תוכן או הגבלת זמן. כל התחברות היא משתמש אחד. `src/lib/account.tsx` |
| Age Assurance | לא | אין אימות גיל ואין קריאת טווח גיל. `src/lib/otp.ts` |
| Unrestricted Web Access | לא | אין דפדפן פתוח. קישורים נפתחים רק ליעד שהמשתמש לחץ עליו. `src/lib/calendar.ts`, `src/components/ContactBlock.tsx` |
| User-Generated Content | כן | פרופיל פומבי (טקסט ותמונה) וביקורות מופצים לכל מי שגולש. `src/app/privacy.tsx`, `supabase/migrations/0003_calendar.sql` (reviews) |
| Social Media | לא | אין פיד, לייקים, תגובות או שיתוף שמפיצים תוכן. ביקורת יושבת על הפרופיל. `src/components/ReviewList.tsx` |
| Social Media Disabled for Users Under 13 | לא רלוונטי | רק אם סומנים רשת חברתית |
| Messaging and Chat | לא | אין צ'אט. הערה לשיעור גלויה רק לצדדים של אותו שיעור. `src/app/privacy.tsx` |
| Shared Location | לא | אין שיתוף מיקום חי. יישוב נבחר מרשימה. `app.json` (אין הרשאת מיקום), `src/lib/studentLocality.ts` |
| Advertising | לא | `src/app/privacy.tsx` (בלי פרסומות), `package.json` (אין ערכת פרסום) |
| Profanity or Crude Humor | אין | אין ניבול מובנה. טקסט חופשי לא מסונן מראש; יש דיווח. `src/lib/moderation.ts` |
| Horror/Fear Themes | אין | אין תוכן כזה בקוד או במסכים |
| Alcohol, Tobacco, or Drug Use or References | אין | אין |
| Dating and Relationships | לא | החיבור הוא לשיעור או לאימון, לא להיכרויות |
| Medical or Treatment Information | אין | אין אבחון ואין הנחיות טיפול |
| Health or Wellness Topics | אין | ספורט הוא לוח אימונים, לא המלצות כושר או תזונה. `src/lib/domain.ts` |
| Mature or Suggestive Themes | אין | אין |
| Sexual Content or Nudity | אין | תמונת פרופיל היא תמונה שהועלתה, לא תוכן מיני מתוכנן. `src/lib/avatar.native.ts` |
| Graphic Sexual Content and Nudity | אין | אין |
| Cartoon or Fantasy Violence | אין | אין |
| Realistic Violence | אין | אין |
| Prolonged Graphic or Sadistic Realistic Violence | אין | אין |
| Guns or Other Weapons | אין | אין |
| Gambling | לא | אין הימורים ואין מטבע פנימי. `src/app/terms.tsx` |
| Simulated Gambling | אין | אין |
| Contests | אין | אין תחרויות או דירוג בין משתמשים |
| Loot Boxes | לא | אין |

תוכן המשתמשים יכול לכלול ניסוח בלתי צפוי. התשובה «אין» בנושאים הבוגרים נשענת על כך שהאפליקציה לא מציגה את הנושאים האלה בעצמה, ועל כך שיש דיווח וחסימה (`src/components/ContentActions.tsx`, `supabase/migrations/0065_content_reports_and_blocks.sql`). לא מסמנים Frequent כדי «לכסות» טקסט חופשי.

## שאלון גיל, Play

שאלון דירוג התוכן (IARC). הדירוג שמודפס בקונסולה הוא הדירוג שמפרסמים. צפוי Everyone או 3+, עם סימון שמשתמשים יכולים לקיים אינטראקציה. אם הקונסולה מחזירה דירוג גבוה יותר, לא משנים תשובות כדי להוריד אותו.

| שאלה | תשובה | ראיה |
| --- | --- | --- |
| אלימות, דם, פחד | לא | אין בקוד |
| תוכן מיני או עירום | לא | `src/lib/avatar.native.ts` |
| ניבול מובנה | לא | `src/lib/moderation.ts` |
| אלכוהול, טבק או סמים | לא | אין |
| הימורים אמיתיים או מדומים | לא | `src/app/terms.tsx` |
| משתמשים מקיימים אינטראקציה או מחליפים תוכן | כן | פרופיל, ביקורת, הערה לשיעור. `src/app/privacy.tsx` |
| שיתוף המיקום הנוכחי עם משתמשים אחרים | לא | `app.json`, `src/lib/studentLocality.native.ts` |
| רכישת מוצרים דיגיטליים | לא | אין רכישה בתוך האפליקציה. `src/app/terms.tsx`, `src/app/privacy.tsx` |
| גישה חופשית לרשת מתוך האפליקציה | לא | קישורים ליעד שנבחר בלחיצה בלבד |
| מיועד לילדים או לתוכנית המשפחות | לא | קהל היעד הורים, תלמידים ובעלי מקצוע. אין אימות גיל. `src/app/privacy.tsx` |

קהל היעד בפועל: הורים, תלמידים ובעלי מקצוע. לא לסמן שהאפליקציה מיועדת לילדים. סימון גילאי 13 ומטה בטופס קהל היעד מפעיל כללי משפחות; אין בקוד את הבקרות שהכללים האלה דורשים.

## תווית הפרטיות, App Store

אין מעקב (Tracking): אין פרסום, אין קישור לנתונים של חברות אחרות, ואין מכירת מידע. ראיה: `src/app/privacy.tsx`, `package.json`.

כל מה שנאסף קשור לחשבון (Linked to You) ומשמש ל-App Functionality בלבד. לא לסמן Analytics, Product Personalization, Developer's Advertising או Third-Party Advertising.

לא נאסף, ולכן לא מסמנים: Precise Location, Health, Fitness, Payment Info, Credit Info, Purchases, Contacts (ספר כתובות), Emails or Text Messages (תוכן תיבת הדואר או הודעות המכשיר), Audio Data, Browsing History, Crash Data, Performance Data, Advertising Data. הרשאות חסומות: `app.json` (`cameraPermission: false`, בלי מצלמה, מיקרופון, מיקום או אחסון מדיה).

| סוג בטופס | נאסף | מקושר | מעקב | פירוט | ראיה |
| --- | --- | --- | --- | --- | --- |
| Name | כן | כן | לא | שם המשתמש, שם תצוגה של בעל מקצוע, שם על שיעור, שם פרטי בביקורת, שם ברשימה הפרטית | `src/app/privacy.tsx`, `src/lib/account.tsx`, `supabase/migrations/0001_init.sql`, `supabase/migrations/0052_tutor_students.sql` |
| Email Address | כן | כן | לא | אופציונלי. ההתחברות בטלפון, ומייל מוסיפים מהפרופיל. גם כתובת שפורסמה בפרופיל, מייל לתשובה בפנייה, וכתובת חשבון Google של מי שחיבר יומן (בגרסת הדפדפן בלבד) | `src/app/privacy.tsx`, `src/lib/otp.ts`, `supabase/migrations/0082_google_calendar.sql` |
| Phone Number | כן | כן | לא | חובה להתחברות. גם מספר שפורסם בפרופיל, מספר ברשימה פרטית, מספר לתשלום אם סומן אמצעי שדורש מספר | `src/lib/otp.ts`, `src/lib/domain.ts`, `supabase/migrations/0032_payment_methods.sql`, `supabase/migrations/0047_tutor_contact_required.sql`, `supabase/migrations/0052_tutor_students.sql`, `supabase/migrations/0073_auth_users_require_phone.sql` |
| Coarse Location | כן | כן | לא | יישוב מתוך רשימה, לא מיקום המכשיר. נשמר באזור השירות ובחיפוש שנשמר. בחירה לחיפוש שלא נשמרת נשלחת רק כדי להחזיר תוצאות; העותק במכשיר לא יוצא מעבר לזה | `app.json`, `src/lib/studentLocality.ts`, `src/lib/studentLocality.native.ts`, `supabase/migrations/0013_localities.sql`, `supabase/migrations/0030_tutor_alerts.sql` |
| Photos or Videos | כן | כן | לא | תמונת פרופיל בלבד, אופציונלית, מהגלריה, בלי מצלמה | `src/lib/avatar.native.ts`, `app.json` |
| Customer Support | כן | כן | לא | נושא, הודעה ומייל לתשובה בטופס יצירת קשר. מצורף גיבוב של כתובת הרשת למגבלת קצב, בלי לגזור ממנו מיקום | `src/lib/contact.ts`, `supabase/functions/contact/index.ts`, `supabase/migrations/0027_contact_messages.sql` |
| Other User Content | כן | כן | לא | תיאור בפרופיל, שיעורים שנקבעו (מועד, סוג, הערה), ביקורת, הערות ברשימה הפרטית, מועדפים, פירוט דיווח | `src/app/privacy.tsx`, `supabase/migrations/0018_favorites.sql`, `supabase/migrations/0052_tutor_students.sql`, `src/lib/moderation.ts` |
| Search History | כן | כן | לא | רק חיפוש שהמשתמש שמר כהתראה. חיפוש שלא נשמר לא נרשם כהיסטוריה | `supabase/migrations/0030_tutor_alerts.sql`, `src/app/(tabs)/index.tsx` |
| User ID | כן | כן | לא | מזהה החשבון | `supabase/migrations/0001_init.sql` |
| Device ID | כן | כן | לא | אסימון התראות בלבד, אם המשתמש אישר התראות. לא מזהה פרסום. נמחק בהתנתקות מהמכשיר. נשלח לספק ששולח את ההתראה, כמעבד מטעמנו | `src/lib/push.native.ts`, `supabase/migrations/0015_push_tokens.sql`, `src/app/privacy.tsx` |
| Other Financial Info | כן | כן | לא | אופציונלי: קישור תשלום, סימון אמצעי, וסימון אם מפגש שולם. אין מספר כרטיס ואין חשבון בנק | `src/app/privacy.tsx`, `src/app/terms.tsx`, `supabase/migrations/0032_payment_methods.sql`, `supabase/migrations/0061_lesson_marks.sql`, `src/lib/domain.ts` |

מגדר אופציונלי בפרופיל ספורט («אישה» או «גבר», או בלי לציין) אינו Sensitive Info בטופס הזה: אין נטייה מינית, דת או בריאות. הוא חלק מהפרופיל הפומבי. ראיה: `supabase/migrations/0056_tutor_gender.sql`. ב-Play הוא כן «Other info», בטבלה למטה.

נשאר במכשיר ולא נחשב איסוף: מחרוזת ההתחברות (`src/lib/supabase.native.ts`) והיישוב האחרון לחיפוש (`src/lib/studentLocality.native.ts`), כל עוד לא נשמר כהתראה.

מחיקת חשבון קיימת באפליקציה: פרופיל, מחיקת חשבון. ראיה: `src/app/(tabs)/profile.tsx`, `src/app/delete-account.tsx`, `src/app/privacy.tsx`. מחיקה מסירה את החשבון ומזהים משיעורים שעברו. ביקורת נשארת עם שם כללי. ראיה: `supabase/migrations/0025_reviews_per_student.sql`.

הצפנה: `usesNonExemptEncryption: false` ב-`app.json`. התעבורה אל השרת ב-HTTPS. ראיה: `src/lib/config.ts`.

## Data safety, Play

נבדק מול הקוד ב-18 בדצמבר 2026. אוספים נתונים: כן. משתפים עם צד שלישי: לא, לכל הסוגים למטה. אין פרסומות, אין מעקב, אין ערכת ניתוח או דיווח קריסות, ואין מזהה פרסום. ראיה: `package.json`, `app.json`, `src/app/privacy.tsx`.

«שיתוף» בטופס הוא העברה לצד שלישי לשימוש שלו. ספק שמעבד רק מטעמנו (אחסון, דואר, שליחת קוד התחברות, שליחת התראה, שליחת עדכון למספר מאומת) אינו שיתוף. גם לא: פתיחת קישור שהמשתמש לחץ עליו, סנכרון אוטומטי של שיעורים ליומן Google שהמשתמש חיבר בעצמו, והצגה למשתמשים אחרים של אותה אפליקציה. אין מכירה של מידע.

הצפנה במעבר: כן, לכל מה שיוצא מהמכשיר. ראיה: `src/lib/config.ts`.

מחיקה לפי בקשה: כן. באפליקציה (פרופיל, מחיקת חשבון), בדף הציבורי `/delete-account`, וגם דרך יצירת קשר. ראיה: `src/app/delete-account.tsx`, `src/app/privacy.tsx`. ביקורת ישנה נשארת בלי שם מזהה.

אין סקירת אבטחה חיצונית עצמאית. לא לסמן שיש.

יצירת חשבון: מספר טלפון וקוד חד-פעמי ב-SMS, בלי סיסמה. כל משתמש חדש חייב מספר. ראיה: `src/lib/otp.ts`, `src/components/LoginForm.tsx`, `supabase/migrations/0073_auth_users_require_phone.sql`.

לא לסמן: Precise location, Address, User payment info, Purchase history, Credit score, Health info, Fitness info, Emails (תוכן תיבה), SMS or MMS, Other in-app messages, Videos, Audio, Files and docs, Calendar, Contacts, App interactions, Installed apps, Web browsing, Crash logs, Diagnostics, Other app performance data, Advertising ID. אם הקונסולה שואלת על הרשאת מזהה פרסום: האפליקציה לא משתמשת בו.

| סוג | נאסף | משותף | חולף | חובה או בחירה | מטרות | מה בפועל | ראיה |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Name | כן | לא | לא | חובה | App functionality, Account management | שם המשתמש, שם על שיעור, שם תצוגה של בעל מקצוע, שם פרטי בביקורת | `src/app/privacy.tsx`, `src/lib/account.tsx`, `supabase/migrations/0001_init.sql` |
| Phone number | כן | לא | לא | חובה | App functionality, Account management | מספר ההתחברות; עדכוני מפגש אליו רק אחרי אישור. גם מספר שבעל מקצוע פרסם או הזין ברשימה הפרטית | `src/lib/otp.ts`, `supabase/migrations/0072_phone_first_auth.sql`, `supabase/migrations/0052_tutor_students.sql` |
| Email address | כן | לא | לא | בחירה | App functionality, Account management | מייל שהמשתמש הוסיף לעדכונים, מייל שפורסם בפרופיל, מייל לתשובה בפנייה, כתובת חשבון Google של יומן מחובר | `src/lib/otp.ts`, `src/lib/contact.ts`, `supabase/migrations/0082_google_calendar.sql` |
| User IDs | כן | לא | לא | חובה | App functionality, Account management | מזהה החשבון | `supabase/migrations/0001_init.sql` |
| Other actions | כן | לא | לא | בחירה | App functionality | שיעורים שנקבעו (מועד, סוג, סטטוס, סיבת ביטול או דחייה), מועדפים | `src/lib/api.ts`, `supabase/migrations/0018_favorites.sql`, `supabase/migrations/0084_booking_decline_reason.sql` |
| Other user-generated content | כן | לא | לא | בחירה | App functionality, Fraud prevention, security, and compliance | תיאור בפרופיל, הערה לשיעור, ביקורת, הערות ברשימה הפרטית, פנייה, דיווח | `src/app/privacy.tsx`, `src/lib/contact.ts`, `src/lib/moderation.ts` |
| Photos | כן | לא | לא | בחירה | App functionality | תמונת פרופיל מהגלריה, בלי מצלמה | `src/lib/avatar.native.ts`, `app.json` |
| Approximate location | כן | לא | לא | בחירה | App functionality | יישוב מרשימה, לא מהמכשיר | `supabase/migrations/0013_localities.sql`, `src/lib/studentLocality.native.ts`, `app.json` |
| In-app search history | כן | לא | לא | בחירה | App functionality | רק חיפוש שנשמר כהתראה | `supabase/migrations/0030_tutor_alerts.sql` |
| Other financial info | כן | לא | לא | בחירה | App functionality | קישור תשלום, אמצעים שבעל מקצוע מקבל, סימון ששיעור שולם. אין כרטיס ואין חשבון בנק | `supabase/migrations/0032_payment_methods.sql`, `supabase/migrations/0061_lesson_marks.sql` |
| Other info | כן | לא | לא | בחירה | App functionality | מגדר בפרופיל ספורט, או בלי לציין | `supabase/migrations/0056_tutor_gender.sql` |
| Device or other IDs | כן | לא | לא | בחירה | App functionality | אסימון התראות אחרי אישור; נמחק בהתנתקות | `src/lib/push.native.ts`, `supabase/migrations/0015_push_tokens.sql` |

עדכונים: אישור, דחייה, ביטול ותזכורת למפגש, וסיכום שבועי למי שהפעיל אותו. ההודעה למספר המאומת נשלחת רק אחרי אישור (`profiles.whatsapp_opt_in`, ברירת מחדל כבויה) ואפשר לכבות אותה בפרופיל. בלי אישור העדכון נשלח במייל, אם יש מייל, ואחרת נשמר באפליקציה. האפליקציה לא קוראת הודעות מהמכשיר, ולכן לא מסמנים SMS or MMS. ראיה: `supabase/functions/send-tutor-notices/whatsapp.ts` (`chooseNoticeChannel`), `src/components/WhatsappConsentPrompt.tsx`, `src/app/(tabs)/profile.tsx`, `supabase/migrations/0071_pro_automations.sql`.

יומן Google: חיבור אופציונלי, רק בגרסת הדפדפן (באפליקציה לטלפון הכפתור מסביר שזה לא זמין). נשמרים כתובת החשבון ואסימון גישה, ומאושרים שיעורים נכתבים ליומן של המשתמש. לא קוראים אירועים מהיומן, ולכן לא מסמנים Calendar. ראיה: `src/lib/googleCalendar.ts`, `supabase/migrations/0082_google_calendar.sql`, `supabase/migrations/0085_student_google_calendar.sql`.

גיבוב כתובת הרשת נשמר עם פניית יצירת קשר בלבד, למגבלת קצב, ולא משמש לגזירת מיקום. אין לו סוג נפרד בטופס; הוא כלול בשורת התוכן שנוצר ובמטרת מניעת הונאה. ראיה: `supabase/functions/contact/index.ts`, `supabase/migrations/0027_contact_messages.sql`.

## הערות לביקורת

מדביקים ל-App Review Information ול-App access. בלי קודים ובלי סיסמאות. את שלבי ההתחברות לוקחים מ-`docs/store-review-login.md`.

```text
הממשק בעברית, מימין לשמאל. אין סיסמה.

התחברות נדרשת לבדיקת חשבון. שלבי ההתחברות ושני חשבונות הבדיקה כתובים ב-docs/store-review-login.md. מדביקים את הבלוק האנגלי משם אל Sign-in required ואל App access, וממלאים את הקודים ממסך האימות. הקודים לא נמצאים בריפו ולא כאן.

אפשר לחפש בלי חשבון. עם חשבון התלמיד קובעים מפגש. עם חשבון בעל המקצוע רואים את לוח הניהול. הפרופיל הזה לא מופיע בחיפוש הציבורי.

התשלום ישירות מול בעל המקצוע, מחוץ לאפליקציה, ואינו חובה.

תוכן שמפרסמים משתמשים: פרופיל, ביקורת והערה לשיעור. יש דיווח וחסימה בתוך האפליקציה.

אין פרסומות, אין מעקב, ואין גישה למיקום המכשיר. מחיקת חשבון: פרופיל, ואז מחיקת חשבון.
הצפנה: ראו usesNonExemptEncryption=false. iPad לא נתמך.
```
