# STORE.md — הכנה להגשה ל-App Store ול-Google Play

עודכן: 17 בדצמבר 2026. מסמך פנימי; הטקסטים לחנות עצמם נמצאים למטה וגם ב-`store/listing.md`.
שם בחנויות: **Leenk – מורים פרטיים**. שם על מסך הבית: **Leenk** (`locales/he.json`).

## מזהים והגדרות בנייה

| פריט | ערך |
|------|-----|
| iOS bundle identifier | `com.mifgash.app` (כבר הוגדר, לא שונה) |
| Android package | `com.mifgash.app` (כבר הוגדר, לא שונה) |
| גרסה | `1.0.0`, buildNumber `1`, versionCode `1` (`eas.json`: `appVersionSource: remote`, production עם `autoIncrement`) |
| EAS project | `ce242c91-7a54-4481-bc0c-87e3011272bc`, owner `giladaloni` |
| פרופילים | development (dev client, APK), development-simulator, preview (APK פנימי), production |
| אייקון / adaptive / splash | `assets/images/icon.png` 1024×1024 בלי alpha; adaptive עם foreground/background/monochrome על `#35136A`; splash `splash-icon.png` על `#35136A` (`npm run check:store-assets`) |
| RTL | `expo-localization` עם `supportsRTL: true`, `forcesRTL: true`; Android `supportsRtl="true"` |
| שפה | `CFBundleAllowMixedLocalizations`, ו-`CFBundleDevelopmentRegion: he` (נוסף) |
| הצפנה | `usesNonExemptEncryption: false` |
| הרשאות iOS | רק `NSPhotoLibraryUsageDescription` בעברית (בחירת תמונת פרופיל), גם ב-`infoPlist` וגם בתוסף התמונות. מצלמה ומיקרופון כבויים. להתראות אין מחרוזת שימוש ב-Info.plist (דיאלוג המערכת). `NSLocalNetworkUsageDescription` של dev-client מוסר אוטומטית בבניית Release כל עוד הנוסח נשאר ברירת המחדל של Expo |
| קישורים | `associatedDomains`: `applinks:mifgash-il.pages.dev`. אנדרואיד: intent filter ל-`https://mifgash-il.pages.dev` עם `autoVerify`. קובץ האימות של אפל עדיין לא באתר (ראו למטה) |
| הרשאות Android | INTERNET, ACCESS_NETWORK_STATE (טעינת תמונות), VIBRATE, POST_NOTIFICATIONS. חסום ב-`blockedPermissions`: CAMERA, RECORD_AUDIO, אחסון חיצוני ו-READ_MEDIA_*, SYSTEM_ALERT_WINDOW, RECEIVE_BOOT_COMPLETED (אין התראות מקומיות מתוזמנות) |
| תיקיות native | אין בריפו (managed). נבדק עם `expo prebuild --no-install` בתיקייה זמנית |

## טקסטים לחנות

**שם (עד 30 תווים):** Leenk – מורים פרטיים

**כותרת משנה ל-iOS (עד 30):** מורים פרטיים, בלי מאמץ

**תיאור קצר ל-Google Play (עד 80 תווים):**
מצאו מורה פרטי ללימודים או למוזיקה, לפי מקצוע, אזור ומחיר, וקבעו שיעור ביומן.

**תיאור מלא:**

Leenk (לינק) מחברת בין תלמידים והורים לבין מורים פרטיים בישראל, ללימודים ולמוזיקה.

חיפוש מורים
• חיפוש לפי תחום, מקצוע, רמה, אונליין או פרונטלי, מחיר ויישוב.
• סינון לפי יום עם שעה פנויה ומיון לפי המלצה, מחיר או דירוג.
• פרופיל לכל מורה: תיאור, מקצועות, מחירים, זמינות, ביקורות ופרטי קשר שהמורה בחר לפרסם.

קביעת שיעורים
• בוחרים סוג שיעור, יום ושעה פנויה ושולחים בקשה.
• המורה מאשר, דוחה או מציע מועד אחר, ומקבלים עדכון.
• "השיעורים שלי": מעקב, ביטול או שינוי מועד עד המועד שהמורה הגדיר, והוספה ליומן.

משפחה
• הורה יכול לנהל פרופילים של כמה ילדים ולקבוע שיעורים עבורם.

התראות על מורים חדשים
• שומרים חיפוש ומקבלים עדכון כשמורה חדש שמתאים אליו מצטרף.

למורים
• הצטרפות כמורה, עריכת פרופיל, סוגי שיעורים ומחירים, שעות פעילות וימי חופש.
• ניהול בקשות ושיעורים בלוח יומי ושבועי.

תשלום
• התשלום על השיעור מתבצע ישירות מול המורה, מחוץ לאפליקציה. אין רכישות בתוך האפליקציה.

פרטיות
• בלי פרסומות ובלי מעקב. אפשר למחוק את החשבון מתוך האפליקציה.

**מילות מפתח ל-iOS (עד 100 תווים):**
link,לינק,מורה פרטי,שיעור פרטי,שיעורים פרטיים,מתמטיקה,אנגלית,בגרות,פסיכומטרי,מוזיקה,גיטרה,פסנתר

**קטגוריה:** Education (ראשית), Lifestyle (משנית ב-iOS). Google Play: Education.

## כתובות

| שדה | כתובת | סטטוס |
|-----|-------|-------|
| Support URL | https://mifgash-il.pages.dev/contact | 200 |
| Marketing URL | https://mifgash-il.pages.dev/ | 200 |
| Privacy Policy URL | https://mifgash-il.pages.dev/privacy | 200 |
| Terms | https://mifgash-il.pages.dev/terms | 200 |
| Account deletion URL (Google Play) | https://mifgash-il.pages.dev/delete-account | 200 (דורש התחברות כדי למחוק) |

הערה: הכתובות על חשבון אישי. אם רוצים דומיין משלהם, זו עלות שדורשת אישור.

## מה האפליקציה אוספת (לפי הסכמה והקוד)

- חשבון: מייל (התחברות בקוד חד-פעמי), שם ותפקיד (`profiles`).
- מורה (`tutors`, `tutor_private`): שם תצוגה, תיאור, תמונה, מקצועות, רמות, יישוב בסיס ורדיוס, אונליין/פרונטלי, מחירים, לוח זמנים; פרטי קשר אופציונליים (טלפון, מייל, וואטסאפ) ואמצעי תשלום אופציונליים.
- שיעורים (`bookings`): מועד, הערה, סטטוס, סימון תשלום, שם התלמיד.
- משפחה (`families`, `student_profiles`, `family_members`): שמות בני משפחה ותפקיד.
- ביקורות (`reviews`): דירוג וטקסט.
- מועדפים והתראות על מורים חדשים (`favorites`, `tutor_alerts`): החיפוש השמור.
- יצירת קשר (`contact_messages`): נושא, הודעה, מייל לתשובה אם נמסר, וגיבוב של כתובת IP למניעת שימוש לרעה.
- אפליקציה לטלפון (`push_tokens`): מזהה התראות של המכשיר, אם אושרו התראות; נמחק בהתנתקות.
- במכשיר בלבד: פרטי התחברות והיישוב שנבחר בחיפוש.
- אין: מיקום GPS, אנשי קשר, פרסומות, אנליטיקס או מעקב, פרטי אשראי.

## App Store — App Privacy

| סוג | נאסף | מקושר למשתמש | Tracking | מטרה |
|-----|------|--------------|----------|------|
| Contact Info: Email Address | כן | כן | לא | App Functionality |
| Contact Info: Name | כן | כן | לא | App Functionality |
| Contact Info: Phone Number | כן (מורים, אופציונלי) | כן | לא | App Functionality |
| User Content: Photos or Videos | כן (תמונת מורה, אופציונלי) | כן | לא | App Functionality |
| User Content: Customer Support | כן (טופס יצירת קשר) | כן אם מחוברים | לא | App Functionality |
| User Content: Other User Content | כן (תיאור מורה, הערות לשיעור, ביקורות) | כן | לא | App Functionality |
| Identifiers: User ID | כן | כן | לא | App Functionality |
| Identifiers: Device ID | כן (מזהה התראות, native) | כן | לא | App Functionality |
| Location: Coarse Location | כן (יישוב שהמורה בוחר; לא GPS) | כן | לא | App Functionality |
| Purchases / Financial Info | לא (התשלום מחוץ לאפליקציה; נשמר רק סימון "שולם" ואמצעי תשלום אופציונלי שהמורה מפרסם) | | | |

Tracking: לא. Data used to track you: אין.

## Google Play — Data safety

- האם האפליקציה אוספת או משתפת מידע נדרש? כן, אוספת.
- האם המידע מוצפן במעבר? כן.
- האם אפשר לבקש מחיקת מידע? כן, מחיקת חשבון באפליקציה ובכתובת המחיקה.
- חשבון: נוצר עם מייל וקוד חד-פעמי.

| סוג | נאסף | משותף | חובה/אופציונלי | מטרה |
|-----|------|-------|----------------|------|
| Personal info: Email address | כן | לא | חובה לחשבון | App functionality, Account management |
| Personal info: Name | כן | לא | חובה | App functionality |
| Personal info: Phone number | כן | לא | אופציונלי | App functionality |
| Personal info: User IDs | כן | לא | חובה | App functionality, Account management |
| Location: Approximate location | כן (יישוב נבחר) | לא | אופציונלי | App functionality |
| Photos and videos: Photos | כן | לא | אופציונלי | App functionality |
| Messages: Other in-app messages | לא (אין צ'אט) | | | |
| App activity: Other user-generated content | כן (ביקורות, תיאורים, הערות, פניות) | לא | אופציונלי | App functionality |
| App info and performance | לא | | | |
| Device or other IDs | כן (מזהה התראות) | לא | אופציונלי | App functionality |

"משותף": לא, כי העברת מידע לספקי שירות שמעבדים אותו עבורנו לא נחשבת שיתוף לפי ההגדרה של Google.

## דירוג גיל

- אלימות, מיניות, שפה גסה, סמים, הימורים, אימה: אין.
- תוכן שנוצר על ידי משתמשים: כן (פרופילי מורים וביקורות). אין צ'אט בין משתמשים.
- גישה לא מוגבלת לאינטרנט: לא.
- Made for Kids / קהל יעד: לא לילדים; קהל יעד מומלץ 13+ / 18+ (הורים ותלמידים). Google Play: לא לכלול קבוצות גיל של ילדים, כדי לא להיכנס למדיניות Families.
- תוצאה צפויה: 4+ / Everyone. לבדוק מול השאלון העדכני.

## חשבון ביקורת

שני חשבונות קבועים: תלמיד במספר `050-9990040` (פרופיל נועה לוי) ומורה מאושרת במספר `050-9990041` (יעל מזרחי, לא בחיפוש הציבורי). אין סיסמה. מסך ההתחברות הוא «כניסה עם מספר טלפון», והקוד בן 6 הספרות נמצא בהגדרות ה-Auth של Supabase (`sms_test_otp`) ולא במאגר. הנוסח להדבקה ב-App Store Connect וב-Play Console: בריפו הפרטי `k4vwm25nw7-code/mifgash-private` (`docs/store-review-login.md`).

## צילומי מסך

| פלטפורמה | גודל | כמות |
|----------|------|------|
| iPhone 6.9" | 1320 × 2868 או 1290 × 2796 | 3–8 |
| iPhone 6.5" (אם לא מעלים 6.9") | 1284 × 2778 או 1242 × 2688 | 3–8 |
| iPad | לא נדרש (`supportsTablet: false`) | |
| Android טלפון | 1080 × 1920 לפחות, יחס עד 2:1 | 2–8 |
| Android Feature graphic | 1024 × 500 | 1 |
| Android אייקון | 512 × 512 | 1 |

מסכים מוצעים: חיפוש מורים, פרופיל מורה, בחירת מועד, השיעורים שלי, לוח המורה. `node scripts/screenshots.mjs --store` מייצר ios-6.7 ו-android-phone. חסרים: גודל 6.9" ו-Feature graphic.

## רשימת בדיקה

- [ ] **Before first store submission: switch the GitHub repo back to private (Gilad approves)**
- [ ] **Right after that: rotate the store-review 6-digit codes in Supabase Auth `sms_test_otp` and update the review notes in mifgash-private**

### אפשר בלי כסף (נעשה / נשאר)
- [x] מזהים, גרסאות, אייקונים, splash, RTL, הרשאות
- [x] `npx expo-doctor`: 20/20
- [x] עמודי פרטיות, תנאים ומחיקת חשבון זמינים
- [x] טיוטות טקסטים, פרטיות ודירוג (כאן)
- [ ] צילומי מסך 6.9" ו-Feature graphic
- [x] `mifgash://**` ברשימת כתובות ההפניה המותרות בהתחברות (קישור הגיבוי במייל חוזר לאפליקציה; הקוד ב-`src/lib/otp.ts` כבר שולח את `Linking.createURL('/login')`)
- [x] שיטת התחברות לבודק: שני מספרי בדיקה עם קוד קבוע. ראו `docs/store-review-login.md` בריפו הפרטי `mifgash-private`
- [ ] בדיקה על מכשיר אמיתי / סימולטור של בנייה native (עדיין לא נבנתה)

### דורש את גלעד
- [ ] Apple Developer Program, ‏99$ לשנה, עם ה-Apple ID שלו (אישור לוקח בדרך כלל יום-יומיים)
- [ ] Google Play Console, ‏25$ חד-פעמי. חשבון אישי חדש: בדיקה סגורה עם לפחות 12 בודקים במשך 14 יום רצופים לפני פרסום
- [ ] התחברות ל-Apple ID ואימות דו-שלבי, אישורי חתימה (certificates/profiles) ומפתח העלאה
- [ ] התחברות ל-EAS אם צריך בנייה בענן (התוכנית החינמית)
- [ ] אישור להגשה הראשונה לכל חנות
- [ ] מפתחות התראות (APNs / FCM) אם רוצים התראות push באפליקציה

## חסום עד אישור Apple Developer

אין לבנות לחנות ואין להעלות מפתחות לפני שיש חשבון מאושר. הבנייה עצמה רק סמוך להעלאה.

- [ ] **Team ID.** בלי המזהה אי אפשר לחתום, אי אפשר Associated Domains אמיתי, ואי אפשר את קובץ האימות.
- [ ] **מפתח APNs (קובץ .p8).** ההתראות בקוד כבויות: `NOTIFY_PUSH_ENABLED` לא מוגדר, ולכן פונקציה שנפרסת מהעץ הזה מחזירה 204 ולא שולחת. העותק שרץ היום עדיין קורא את `PUSH_SENDER_ENABLED`. לא לפרוס מחדש את `send-lesson-reminders` לפני שהמפתח הועלה ל-EAS. אין מפתח FCM נפרד במשימה הזו; גם הוא ממתין לחשבון החתימה.
- [ ] **apple-app-site-association.** לא נוסף לריפו ולא לאתר. אחרי שיש Team ID, לפרסם ב-`https://mifgash-il.pages.dev/.well-known/apple-app-site-association` (בלי סיומת, `Content-Type: application/json`) את:

```json
{
  "applinks": {
    "apps": [],
    "details": [
      {
        "appID": "TEAMID.com.mifgash.app",
        "paths": ["*"]
      }
    ]
  }
}
```

החלפת `TEAMID` במזהה האמיתי. `app.json` כבר מכיל `applinks:mifgash-il.pages.dev`.
- [ ] **assetlinks.json לאנדרואיד.** ה-intent filter מוכן עם `autoVerify`, אבל `https://mifgash-il.pages.dev/.well-known/assetlinks.json` צריך את טביעת ה-SHA-256 של מפתח החתימה של Play. בלי הקובץ הקישור לא נפתח אוטומטית באפליקציה.
- [ ] **TestFlight.** דורש את החשבון, תעודות, פרופיל חתימה, ובנייה ראשונה. לא מריצים `eas build` לפני ההעלאה.
- [ ] **תעודות ומפתח העלאה** (certificates / profiles) ו-Apple ID עם אימות דו-שלבי.

## Device test checklist

אחרי בנייה על מכשיר או סימולטור (לא Expo Go: הוא לא כופה RTL ולא פותח `mifgash://`).

- [ ] בקשת התראות לא מופיעה בפתיחה ולא בכניסה. היא מופיעה אחרי הזמנת שיעור ובפרופיל, מתחת להסבר בעברית. סירוב לא שואל שוב באותו מסך. יציאה מוחקת את האסימון.
- [ ] עם `NOTIFY_PUSH_ENABLED` כבוי לא יוצאת התראה. אחרי מפתח APNs והדלקה, תזכורת לשיעור מאושר מגיעה למורה, להורה ולכניסה של אותו פרופיל תלמיד, לא לכניסה של פרופיל אחר במשפחה.
- [ ] אזור בטוח: במסך בית ובפרופיל מורה הפס העליון נשאר כהה בגלילה. במסכי `ScreenShell` הגיבור גולל החוצה, ואייקוני הסטטוס הבהירים עלולים להיעלם על הרקע הלבן. לא תוקן כאן כי פס קבוע לא יושב על הגרדיאנט. פס הטאבים לא אמור לכסות את השורה האחרונה או את פס הבית.
- [ ] מקלדת: בהתחברות, בטופס הצטרפות, בהזמנת שיעור (הכפתור בתחתית עולה מעל המקלדת ב-iOS), ובגליונות (סינון, סדרה, תלמיד, יישוב) השדה הפעיל לא נשאר מתחת למקלדת. באנדרואיד מסך מלא משנה גודל ולא קופץ פעמיים.
- [ ] חזרה: החלקה מהקצה ב-iOS חוזרת ממסך מורה, הזמנה והתחברות. כפתור החזרה של אנדרואיד סוגר גליון ואז יוצא מהמסך.
- [ ] קישורים החוצה: טלפון, מייל, וואטסאפ, קישור תשלום ויומן נפתחים באפליקציה הנכונה. שיתוף פרופיל מעתיק כתובת `https://mifgash-il.pages.dev`.
- [ ] בחירת תמונה: הדיאלוג בעברית, בלי מצלמה, חיתוך מרובע, העלאה, והתצוגה ב-RTL.
- [ ] תאריך: שדה `DD/MM/YYYY` עם מקלדת מספרים נשאר משמאל לימין בתוך מסך RTL (סוף סדרה, ימי חופש). לא להחליף לבורר התאריכים של המערכת לפני בדיקה כזו.
- [ ] אחרי פרסום AASA ו-assetlinks: `https://mifgash-il.pages.dev/tutor?id=` ו-`/join?token=` נפתחים באפליקציה המותקנת. עד אז הם נשארים באתר.
