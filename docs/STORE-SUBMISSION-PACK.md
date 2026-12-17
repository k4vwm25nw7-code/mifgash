# Store submission pack: Leenk (App Store and Google Play)

Complements `docs/store-listing.md` (Hebrew listing copy, age questionnaires, and the evidence tables for the privacy answers, each row with a source file). This file adds the audit summary, English copy, promo text, release notes, a short privacy cheat-sheet, the screenshot shot-list, the reviewer-notes template and the launch-day checklist.

This repo is public. Nothing here is a secret. Every private value is a `<PLACEHOLDER>` that you fill in on the day, from the private repo `k4vwm25nw7-code/mifgash-private` (`docs/store-review-login.md`) or from your own accounts. Never paste a real code, password or phone number into this repo.

Audited against `app.json`, `eas.json`, `package.json`, `src/` and a local `expo prebuild` on 17 December 2026 (version `1.0.0`).

## 1. Audit summary

| Item | Value | Source |
| --- | --- | --- |
| Store name | `Leenk – מורים פרטיים` (20 chars) | `docs/store-listing.md` |
| Home-screen name | `Leenk` | `app.json` (`name`), `locales/he.json` |
| Version | `1.0.0`; iOS `buildNumber` 1, Android `versionCode` 1. `appVersionSource: remote` and `autoIncrement: true` on the production profile, so EAS owns the build numbers | `app.json`, `eas.json` |
| Bundle ID / package | `com.mifgash.app` on both | `app.json` |
| Expo SDK / RN | Expo 58, React Native 0.88 | `package.json` |
| Tablets | Not supported (`supportsTablet: false`); portrait only; light UI only | `app.json` |
| Language | Hebrew only, forced RTL; default region `he` | `app.json` (`expo-localization`, `locales`) |
| Icon / splash | `assets/images/icon.png` (1024, no alpha); Android adaptive layers (foreground, background, monochrome) with background `#35136A`; splash `splash-icon.png` on `#34116B`. Run `npm run check:store-assets` before building | `app.json` |
| Deep links | iOS associated domain `applinks:mifgash-il.pages.dev`; Android https intent filter with `autoVerify` for the same host; scheme `mifgash` | `app.json` |
| Privacy policy | `https://mifgash-il.pages.dev/privacy` | `src/app/privacy.tsx` |
| Terms | `https://mifgash-il.pages.dev/terms` | `src/app/terms.tsx` |
| Support | `https://mifgash-il.pages.dev/contact` | `src/app/contact.tsx` |
| Export compliance | `usesNonExemptEncryption: false` (HTTPS only) | `app.json` |
| iOS permission strings | Only `NSPhotoLibraryUsageDescription` ("Leenk צריך גישה לתמונות כדי לבחור תמונת פרופיל."). No camera, microphone, location, contacts or tracking (ATT) strings | `app.json` |
| Android permissions | Manifest after prebuild: `INTERNET`, `VIBRATE` (haptics). `POST_NOTIFICATIONS` comes from the notifications library when the app asks for it. Removed on purpose: `CAMERA`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `READ_MEDIA_*`, `RECORD_AUDIO`, `RECEIVE_BOOT_COMPLETED`, `SYSTEM_ALERT_WINDOW`. The photo picker needs no storage permission | `app.json` (`blockedPermissions`), prebuild output |
| Push | Expo push token, registered only after the user grants permission, stored via `register_push_token`, removed on sign-out from the device | `src/lib/push.native.ts` |
| Auth | Phone number plus a 6-digit SMS code; no password; email optional; WhatsApp notices opt-in, default off | `src/lib/otp.ts`, `src/lib/authFlow.ts` |
| Account deletion | In the app: Profile, then delete account (`/delete-account`) | `src/app/delete-account.tsx` |
| SDKs / third parties | Backend (database, auth, storage, functions), SMS and WhatsApp delivery, SMTP mail, Expo push service, static web hosting. No analytics, crash reporter, ads, attribution or social SDK in `package.json` | `package.json`, `src/lib/config.ts` |
| Payments | None in the app. Payment is directly between the pro and the client, never required. No in-app purchases | `src/app/terms.tsx` |
| EAS submit | `submit.production.ios` still has `REPLACE_WITH_APPLE_ID`, `REPLACE_WITH_ASC_APP_ID`, `REPLACE_WITH_APPLE_TEAM_ID`; Android track `internal`, draft | `eas.json` |

Open items found by the audit (none blocks this pack):

1. `eas.json` placeholders above must be filled locally at submit time (do not commit real Apple IDs to this public repo; pass them with `eas submit` prompts or a local-only file).
2. `docs/store-listing.md` still has a section "פער מול מדיניות הפרטיות" claiming the privacy page omits phone/WhatsApp updates. `src/app/privacy.tsx` now describes them, so re-read the page once and delete that section if it matches.
3. The EAS project is owned by `giladaloni` (`app.json`). Submit from that account.

## 2. Listing copy

Hebrew is primary. Limits: Apple name 30, subtitle 30, keywords 100, promo text 170, description 4000, what's new 4000. Google name 30, short description 80, full description 4000. No slash gender forms, no vendor names, and payment is never presented as required.

### 2.1 Hebrew

Name (20):

```text
Leenk – מורים פרטיים
```

Subtitle, App Store (22):

```text
לימודים, מוזיקה וספורט
```

Short description, Play (62):

```text
מוצאים מורה או מאמן לפי מקצוע ויישוב, וקובעים מפגש בזמן הפנוי.
```

Promotional text, App Store (about 120, can change without a new build):

```text
מחפשים מורה, מאמן או מורה למוזיקה? בוחרים מקצוע ויישוב, רואים שעות פנויות וקובעים מפגש. בלי פרסומות ובלי מעקב.
```

Keywords, App Store (95):

```text
link,לינק,מורה פרטי,שיעור פרטי,מאמן,לימודים,מוזיקה,ספורט,בגרות,אונליין,הורים,יומן,חינוך,פרונטלי
```

Full description: paste the block under "תיאור מלא" in `docs/store-listing.md` unchanged. It is checked against the shipped features.

What's New, version 1.0:

```text
הגרסה הראשונה של Leenk.
• חיפוש מורים, מאמנים ומורים למוזיקה לפי תחום, מקצוע, רמה, אופן המפגש, מחיר ויישוב.
• קביעת מפגש בשעה פנויה מתוך היומן של בעל המקצוע.
• ניהול פרופילי התלמידים של המשפחה במקום אחד.
• יומן, רשימת תלמידים קבועים וסיכום שבועי לבעלי מקצוע.
• התחברות בקוד חד-פעמי, ומחיקת חשבון מתוך האפליקציה.
```

### 2.2 English

Name (20):

```text
Leenk – Private Tutors
```

Subtitle, App Store (27):

```text
Study, music and sport pros
```

Short description, Play (76):

```text
Find a tutor or coach by subject and town, and book a lesson in a free slot.
```

Promotional text (about 150):

```text
Looking for a tutor, a coach or a music teacher? Pick a subject and a town, see free hours and book a lesson. No ads and no tracking.
```

Keywords, App Store (98):

```text
tutor,private lessons,coach,music,sport,exam,online,parents,schedule,education,Hebrew,Israel,study
```

Full description (English, for the en-US localization if you add one):

```text
Leenk connects students and parents with private tutors and coaches for school subjects, music and sport. The app is in Hebrew, right to left.

Search
• By field, subject, level, lesson format, price and town (chosen from a list).
• Formats: online, in person, or at the pro's place.
• Filter by a day that has a free slot.
• Save favorites, and get an alert when a new pro matches a saved search.

Book a lesson
• Each approved profile shows a description, subjects, prices, hours and the contact details the pro published.
• Choose a lesson type, a day and a free slot. Taken slots are not offered.
• Parents manage all the student profiles of the family. A child's login joins by invitation only and sees only its own profile.

For pros
• A calendar to confirm, decline, cancel or move lessons.
• A private list of regular students, weekly lessons and notes.
• On-device reminders for those who allow notifications.
• Lesson and saved-search updates can go to a verified phone number, and you can turn that off. Without a number, or once turned off, they are sent by email.

After the lesson
• A short rating, shown with a first name only.
• Report a profile, a review or a message, and block a profile.

Payment
Payment is made directly to the pro, outside the app. The app does not process payments and does not require you to set up a payment method.

No ads and no tracking. The town is picked from a list, with no access to the device location. Sign-in uses a one-time code, with no password. You can delete your account inside the app.
```

What's New, version 1.0 (English):

```text
First release of Leenk.
• Search tutors, coaches and music teachers by field, subject, level, format, price and town.
• Book a lesson in a free slot from the pro's calendar.
• Manage the family's student profiles in one place.
• A calendar, a regular-students list and a weekly summary for pros.
• One-time-code sign-in, and account deletion inside the app.
```

## 3. Privacy answers, short form

The full tables with a source file per row are in `docs/store-listing.md` ("תווית הפרטיות, App Store" and "Data safety, Play"). Use this cheat-sheet to fill the forms, and check any doubtful row against that file.

### 3.1 Apple App Privacy

- Do you or your third-party partners collect data from this app: Yes.
- Tracking: No. No ads, no data linked with other companies' data, no data sold. App Tracking Transparency is not used.
- Every type below is Linked to You, purpose App Functionality only. Not used for Analytics, Personalization, Developer's Advertising or Third-Party Advertising.

| Data type | Collected | Notes |
| --- | --- | --- |
| Name | Yes | Account, family profile, lesson and review first name |
| Email Address | Yes | Optional |
| Phone Number | Yes | Sign-in number; also the optional published number |
| Coarse Location | Yes | Town picked from a list; no device location |
| Photos or Videos | Yes | Optional profile photo from the gallery |
| Customer Support | Yes | Contact form message |
| Other User Content | Yes | Profile text, reviews, lesson notes, favorites, reports |
| Search History | Yes | Only a search the user saves as an alert |
| User ID | Yes | Account id |
| Device ID | Yes | Push token only, after permission |
| Other Financial Info | Yes | Optional payment link and which methods a pro accepts; no card or bank data |

Not collected: precise location, health, fitness, purchases, contacts, audio, browsing history, crash and performance data, advertising data, sensitive info.

### 3.2 Google Play Data safety

- Collects data: Yes. Shares data with third parties: No (service providers acting for the app are not sharing). Encrypted in transit: Yes. Deletion on request: Yes (in the app and via the contact page). Independent security review: No.
- Account creation: phone number plus one-time code. Account deletion URL: `https://mifgash-il.pages.dev/delete-account` is an in-app screen, so for the console's web-URL field use `https://mifgash-il.pages.dev/contact` and describe the in-app path (Profile, delete account) in the text box.

| Type | Collected | Shared | Optional | Purpose |
| --- | --- | --- | --- | --- |
| Name | Yes | No | Required | App functionality, Account management |
| Email address | Yes | No | Optional | App functionality, Account management |
| User IDs | Yes | No | Required | App functionality, Account management |
| Phone number | Yes | No | Required | App functionality, Account management |
| Other info (optional gender on a sport profile) | Yes | No | Optional | App functionality |
| Approximate location | Yes | No | Optional | App functionality |
| Other financial info | Yes | No | Optional | App functionality |
| Photos | Yes | No | Optional | App functionality |
| In-app search history | Yes | No | Optional | App functionality |
| Other user-generated content | Yes | No | Optional | App functionality, Fraud prevention, security and compliance |
| Other actions (favorites) | Yes | No | Optional | App functionality |
| Device or other IDs (push token) | Yes | No | Optional | App functionality |

WhatsApp and SMS: the app sends the sign-in code by SMS and, only after the user opts in, lesson updates by WhatsApp. It never reads device messages, so do not tick "SMS or MMS". Content rating: use the IARC answers in `docs/store-listing.md`. Target audience: parents, students and pros; do not select the children's program.

## 4. Screenshot shot-list

Six screens, same order on every device. Capture from the web build against the demo fixtures (no real users): `node scripts/screenshots.mjs --url http://localhost:3000/ --store --out <DIR>`. The script writes `ios-6.7/` (1290x2796) and `android-phone/` (1080x1920) and covers the first five rows. Row 6 is a manual capture from a development build.

| # | Screen | Show | Caption (Hebrew) |
| --- | --- | --- | --- |
| 1 | Search (home) | List of demo pros with the category chips | מוצאים מורה או מאמן |
| 2 | Pro profile | Photo, subjects, prices, reviews, contact | הפרופיל המלא לפני שמזמינים |
| 3 | Slot picker | Lesson type, day, free hours | בוחרים שעה פנויה |
| 4 | My lessons | Next lesson, confirmed status | כל השיעורים במקום אחד |
| 5 | Pro availability | Weekly hours, lesson types, booking rules | יומן שבועי לבעלי מקצוע |
| 6 | Family switcher | Two student profiles in one family | פרופיל לכל ילד, חשבון אחד |

Sizes:

- iPhone 6.9" (required if the app has no 6.5" set): 1290x2796 from the script is accepted. Exact alternatives: 1320x2868 or 1260x2736.
- iPhone 6.5": 1242x2688 or 1284x2778. Resize from the 6.7" set, or capture at that viewport. Not needed when a 6.9" set exists.
- iPad: not required, because `supportsTablet` is false.
- Android phone: 1080x1920 from the script (16:9, 2 to 8 images, min 320px, max 3840px).
- Optional: Play feature graphic 1024x500 from the brand assets; check `npm run check:store-assets` for icon rules.
- Rules: demo data only, no real names, phone numbers or faces; no device frames with a different OS; no price or ranking claims that the app does not show.

## 5. App Review notes template

Paste into App Review Information, "Notes" and "Sign-in required". Fill the placeholders from the private repo only.

```text
Leenk connects students and parents with private tutors and coaches in Israel. The interface is Hebrew, right to left. There is no password: sign-in is a phone number plus a 6-digit SMS code.

Sign-in is required to test accounts.
Student test account phone: <STUDENT_TEST_PHONE>
Pro test account phone: <PRO_TEST_PHONE>
For the code, enter the fixed test code: <TEST_CODE>
(Values are in the private store-review document and are rotated after review.)

Without an account you can search and view pro profiles. With the student account you can book a lesson. With the pro account you see the calendar dashboard. The pro test profile is not listed in public search.

Payment is made directly to the pro, outside the app, and is never required. There are no in-app purchases and no ads. No tracking. No device location: the town is chosen from a list. The only photo access is the optional profile photo picker.

User-generated content: profiles, reviews and lesson notes. Each can be reported, and profiles can be blocked, inside the app (moderation by the operator).

Account deletion: Profile, then "delete account".
Encryption: HTTPS only (usesNonExemptEncryption = false). iPad is not supported.
Contact for review questions: <REVIEW_CONTACT_NAME>, <REVIEW_CONTACT_PHONE>, <REVIEW_CONTACT_EMAIL>
```

For Play, paste the same text into "App access" with the same placeholders.

## 6. Launch-day checklist

Do these in order. Tick each one; do not skip the private-repo and secret steps.

Before anything else

- [ ] `main` is green: `npx tsc --noEmit && npx expo lint && npm test`, and the latest "Deploy to Cloudflare Pages" run succeeded.
- [ ] `https://mifgash-il.pages.dev/privacy`, `/terms` and `/contact` load and show the current copy. Re-read `/privacy` against section 3 and fix any gap (see open item 2).
- [ ] Live public search shows only the expected demo and approved profiles.

Accounts and secrets

- [ ] Make this repo private first: GitHub, Settings, General, Danger Zone, "Change visibility". Check that Cloudflare Pages and the GitHub Actions secrets still work afterwards (the deploy workflow, `pr-checks.yml`).
- [ ] Create or refresh the store-review logins with `npm run seed:store-review` (reads local secrets; prints no codes). Keep the output in the private repo's `docs/store-review-login.md`, never here.
- [ ] Rotate the `sms_test_otp` map: give each store-review phone a new random 6-digit code in the auth SMS provider settings, update the private document, and confirm a real phone still receives a real code. Do it again after Apple and Google finish review, by removing the reviewer phones from the map.
- [ ] Confirm the Supabase function secrets exist (`CRON_SECRET`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_TO`, `NOTICE_EMAIL_ENABLED`, and the WhatsApp send flag, if used). Do not print them.

Builds

- [ ] `npm run check:store-assets`, then `npx expo-doctor`.
- [ ] Fill the three `REPLACE_WITH_*` values in `eas.json` locally for submit, and do not commit them.
- [ ] `npx eas-cli@latest build --platform ios --profile production` and the same for `--platform android`. The Android output is an app bundle (`.aab`).
- [ ] Smoke-test the production builds on a real iPhone (TestFlight) and a real Android phone: sign-in by SMS, search, booking, push permission prompt, photo picker, account deletion on a throwaway login, RTL layout.
- [ ] `npx eas-cli@latest submit --platform ios --profile production` and the same for Android (track `internal`).

App Store Connect

- [ ] New app: name, bundle ID `com.mifgash.app`, primary language Hebrew, SKU `<SKU>`.
- [ ] Paste section 2 copy (Hebrew; add the English localization if wanted). Add the privacy, terms and support URLs.
- [ ] Fill App Privacy from 3.1 and the age questionnaire from `docs/store-listing.md`.
- [ ] Upload screenshots from section 4. Select the build. Paste the review notes from section 5 and the contact details.
- [ ] Export compliance: answer "No" to non-exempt encryption (matches `app.json`).
- [ ] Submit for review. Release manually after approval.

Google Play Console

- [ ] New app: default language Hebrew, App or Game: App, Free.
- [ ] Store listing from section 2, graphics from section 4, privacy policy URL.
- [ ] Data safety from 3.2, content rating (IARC), target audience (not children), ads: No, news app: No, government app: No.
- [ ] App access: paste the section 5 notes with placeholders filled.
- [ ] Closed testing (required for new personal developer accounts before production): create a closed track, upload the `.aab`, add at least 12 testers by email list or Google Group, and get them to opt in. They must stay opted in for 14 continuous days. Write the start date here: `<CLOSED_TEST_START_DATE>`.
- [ ] Collect tester feedback during the 14 days, fix issues with a new build (EAS increments `versionCode`), and upload it to the same track.
- [ ] After day 14, apply for production access in the Console and answer the questions about testing and feedback.
- [ ] Production release, staged rollout (start at 20%).

After release

- [ ] Remove the reviewer phones from `sms_test_otp` and delete the store-review logins if no longer needed.
- [ ] Run `npm run cleanup:test-users`.
- [ ] Record version, build numbers and dates in the private repo.
