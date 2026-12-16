# STORE.md — הכנה להגשה ל-App Store ול-Google Play

עודכן: 14 בדצמבר 2026. מסמך פנימי; הטקסטים לחנות עצמם נמצאים למטה וגם ב-`store/listing.md`.
שם בחנויות: **מפגש – מורים פרטיים**. שם על מסך הבית: **מפגש** (`locales/he.json`).

## מזהים והגדרות בנייה

| פריט | ערך |
|------|-----|
| iOS bundle identifier | `com.mifgash.app` (כבר הוגדר, לא שונה) |
| Android package | `com.mifgash.app` (כבר הוגדר, לא שונה) |
| גרסה | `1.0.0`, buildNumber `1`, versionCode `1` (`eas.json`: `appVersionSource: remote`, production עם `autoIncrement`) |
| EAS project | `ce242c91-7a54-4481-bc0c-87e3011272bc`, owner `giladaloni` |
| פרופילים | development (dev client, APK), development-simulator, preview (APK פנימי), production |
| אייקון / adaptive / splash | `assets/images/icon.png` 1024×1024 בלי alpha; adaptive עם foreground/background/monochrome; splash `splash-icon.png` על `#1E1A6B` (`npm run check:store-assets`) |
| RTL | `expo-localization` עם `supportsRTL: true`, `forcesRTL: true`; Android `supportsRtl="true"` |
| שפה | `CFBundleAllowMixedLocalizations`, ו-`CFBundleDevelopmentRegion: he` (נוסף) |
| הצפנה | `usesNonExemptEncryption: false` |
| הרשאות iOS | רק `NSPhotoLibraryUsageDescription` בעברית (בחירת תמונת פרופיל). מצלמה ומיקרופון כבויים. `NSLocalNetworkUsageDescription` של dev-client מוסר אוטומטית בבניית Release |
| הרשאות Android | INTERNET, VIBRATE, POST_NOTIFICATIONS, READ/WRITE_EXTERNAL_STORAGE עד SDK 32 (בורר תמונות ישן), SYSTEM_ALERT_WINDOW (מ-React Native). CAMERA ו-RECORD_AUDIO מוסרים |
| תיקיות native | אין בריפו (managed). נבדק עם `expo prebuild --no-install` בתיקייה זמנית |

## טקסטים לחנות

**שם (עד 30 תווים):** מפגש – מורים פרטיים

**כותרת משנה ל-iOS (עד 30):** מורים פרטיים, בלי מאמץ

**תיאור קצר ל-Google Play (עד 80 תווים):**
מצאו מורה פרטי ללימודים או למוזיקה, לפי מקצוע, אזור ומחיר, וקבעו שיעור ביומן.

**תיאור מלא:**

מפגש מחברת בין תלמידים והורים לבין מורים פרטיים בישראל, ללימודים ולמוזיקה.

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
מורה פרטי,שיעורים פרטיים,מתמטיקה,אנגלית,בגרות,פסיכומטרי,מוזיקה,גיטרה,פסנתר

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

## חשבון ביקורת (תוכנית בלבד, לא נוצר)

ההתחברות היא בקוד חד-פעמי שנשלח למייל, ולכן הבודק לא יכול לקבל קוד לתיבה שלנו. אפשרויות:
1. להפעיל בבניית החנות את קוד ה-SMS (`EXPO_PUBLIC_WHATSAPP_AUTH`) ולתת לבודק מספר וקוד קבוע לבדיקה. ראו `docs/store-review-login.md`.
2. ליצור חשבון בדיקה שהקוד שלו נמסר בהערות לביקורת, רק אם אפשר בלי לפגוע באבטחה של משתמשים אחרים. דורש תכנון ובדיקה מלאה.
3. לתת לבודק גישה לתיבת מייל ייעודית של הבדיקה.

להכין שני חשבונות: תלמיד (או הורה עם ילד) ומורה מאושר עם סוגי שיעור ושעות. חשבונות בדיקה לא יופיעו בחיפוש הציבורי (מורים שאינם דמו וחשבונות בדיקה מוסתרים), ולכן צריך לוודא שהבודק רואה מורים לבדיקה. לא ליצור אותם בלייב עד שמחליטים.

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

### אפשר בלי כסף (נעשה / נשאר)
- [x] מזהים, גרסאות, אייקונים, splash, RTL, הרשאות
- [x] `npx expo-doctor`: 20/20
- [x] עמודי פרטיות, תנאים ומחיקת חשבון זמינים
- [x] טיוטות טקסטים, פרטיות ודירוג (כאן)
- [ ] צילומי מסך 6.9" ו-Feature graphic
- [x] `mifgash://**` ברשימת כתובות ההפניה המותרות בהתחברות (קישור הגיבוי במייל חוזר לאפליקציה; הקוד ב-`src/lib/otp.ts` כבר שולח את `Linking.createURL('/login')`)
- [ ] להחליט על שיטת התחברות לבודק
- [ ] בדיקה על מכשיר אמיתי / סימולטור של בנייה native (עדיין לא נבנתה)

### דורש את גלעד
- [ ] Apple Developer Program, ‏99$ לשנה, עם ה-Apple ID שלו (אישור לוקח בדרך כלל יום-יומיים)
- [ ] Google Play Console, ‏25$ חד-פעמי. חשבון אישי חדש: בדיקה סגורה עם לפחות 12 בודקים במשך 14 יום רצופים לפני פרסום
- [ ] התחברות ל-Apple ID ואימות דו-שלבי, אישורי חתימה (certificates/profiles) ומפתח העלאה
- [ ] התחברות ל-EAS אם צריך בנייה בענן (התוכנית החינמית)
- [ ] אישור להגשה הראשונה לכל חנות
- [ ] מפתחות התראות (APNs / FCM) אם רוצים התראות push באפליקציה
