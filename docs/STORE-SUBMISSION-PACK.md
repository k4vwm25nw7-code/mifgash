# Store submission pack: Comen (App Store and Google Play)

Complements `docs/store-listing.md` (Hebrew listing copy, age questionnaires, and the evidence tables for the privacy answers, each row with a source file). This file adds the Google Play checklist for 19 December 2026, the audit summary, English copy, promo text, release notes, a short privacy cheat-sheet, the screenshot shot-list, the reviewer-notes template and the launch-day checklist.

This repo is public. Nothing here is a secret. Every private value is a `<PLACEHOLDER>` that you fill in on the day, from the private repo `k4vwm25nw7-code/mifgash-private` (`docs/store-review-login.md`) or from your own accounts. Never paste a real code, password or phone number into this repo.

Audited against `app.json`, `eas.json`, `package.json`, `src/` and a local `expo prebuild` on 17 December 2026 (version `1.0.0`), and re-checked on 18 December 2026 after the family feature was removed: every login is one regular user, with no family invites, parent and child roles or profile switching.

## 0. Google Play, 19 December 2026

Short order for the day. Nothing here submits by itself; each step is done by hand. No codes or secrets go into this repo.

- [ ] Make this repo private first (GitHub, Settings, General, "Change visibility"). Then check that the deploy workflow and `pr-checks.yml` still run.
- [ ] Only after the repo is private: rotate the store-review login codes (new codes in the auth SMS test settings, update `docs/store-review-login.md` in the private repo `k4vwm25nw7-code/mifgash-private`). Rotating earlier would put the new codes in place while the repo is still public.
- [ ] Android build: `npm run check:store-assets`, `npx expo-doctor`, then `npx eas-cli@latest build --platform android --profile production` (an `.aab`; EAS increments `versionCode`). Smoke-test it on a real Android phone: SMS sign-in, search, booking, notification prompt, photo picker, account deletion on a throwaway login, RTL.
- [ ] Play Console: listing from section 2, screenshots from section 4, URLs from "Public URLs", Data safety from 3.2, IARC and target audience from `docs/store-listing.md`, App access from section 5.
- [ ] Closed testing: a new personal developer account needs at least 12 testers opted in for 14 continuous days before it can apply for production. Upload the `.aab` to a closed track, add the testers, and write the start date in the private repo.
- [ ] After 18:48 Israel time, when Google branding verification is done and the mifgash-il redirect is live, open the four URLs again on both hosts.

## 1. Audit summary

| Item | Value | Source |
| --- | --- | --- |
| Store name | `Comen – מורים פרטיים` (20 chars) | `docs/store-listing.md` |
| Home-screen name | `Comen` | `app.json` (`name`), `locales/he.json` |
| Version | `1.0.0`; iOS `buildNumber` 1, Android `versionCode` 1. `appVersionSource: remote` and `autoIncrement: true` on the production profile, so EAS owns the build numbers | `app.json`, `eas.json` |
| Bundle ID / package | `com.mifgash.app` on both | `app.json` |
| Expo SDK / RN | Expo 58, React Native 0.88 | `package.json` |
| Tablets | Not supported (`supportsTablet: false`); portrait only; light UI only | `app.json` |
| Language | Hebrew only, forced RTL; default region `he` | `app.json` (`expo-localization`, `locales`) |
| Icon / splash | `assets/images/icon.png` (1024, no alpha); Android adaptive layers (foreground, background, monochrome) with background `#35136A`; splash `splash-icon.png` on `#34116B`. Run `npm run check:store-assets` before building | `app.json` |
| Deep links | iOS associated domain `applinks:comen-il.pages.dev`; Android https intent filter with `autoVerify` for the same host; scheme `mifgash` (internal id, stays) | `app.json` |
| Privacy policy | `/privacy` (see "Public URLs" below) | `src/app/privacy.tsx` |
| Terms | `/terms` | `src/app/terms.tsx` |
| Support | `/contact` | `src/app/contact.tsx` |
| Account deletion page | `/delete-account`; signed out it explains the steps and what is deleted, signed in it deletes | `src/app/delete-account.tsx` |
| Export compliance | `usesNonExemptEncryption: false` (HTTPS only) | `app.json` |
| iOS permission strings | Only `NSPhotoLibraryUsageDescription` ("Comen צריך גישה לתמונות כדי לבחור תמונת פרופיל."). No camera, microphone, location, contacts or tracking (ATT) strings | `app.json` |
| Android permissions | Manifest after prebuild: `INTERNET`, `VIBRATE` (haptics). `POST_NOTIFICATIONS` comes from the notifications library when the app asks for it. Removed on purpose: `CAMERA`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `READ_MEDIA_*`, `RECORD_AUDIO`, `RECEIVE_BOOT_COMPLETED`, `SYSTEM_ALERT_WINDOW`. The photo picker needs no storage permission | `app.json` (`blockedPermissions`), prebuild output |
| Push | Expo push token, registered only after the user grants permission, stored via `register_push_token`, removed on sign-out from the device | `src/lib/push.native.ts` |
| Auth | Phone number plus a 6-digit SMS code; no password; email optional; WhatsApp notices opt-in, default off | `src/lib/otp.ts`, `src/lib/authFlow.ts` |
| Account deletion | In the app: Profile, then delete account (`/delete-account`) | `src/app/delete-account.tsx` |
| SDKs / third parties | Backend (database, auth, storage, functions), SMS and WhatsApp delivery, SMTP mail, Expo push service, static web hosting. No analytics, crash reporter, ads, attribution or social SDK in `package.json` | `package.json`, `src/lib/config.ts` |
| Payments | None in the app. Payment is directly between the pro and the client, never required. No in-app purchases | `src/app/terms.tsx` |
| EAS submit | `submit.production.ios` still has `REPLACE_WITH_APPLE_ID`, `REPLACE_WITH_ASC_APP_ID`, `REPLACE_WITH_APPLE_TEAM_ID`; Android track `internal`, draft | `eas.json` |

### Public URLs

Checked on 18 December 2026. All four paths return HTTP 200 and the same build on both hosts:

| Page | Loads today | In-app link (main) | Paste into the store forms |
| --- | --- | --- | --- |
| Privacy | `https://mifgash-il.pages.dev/privacy` and `https://comen-il.pages.dev/privacy` | comen-il | `https://comen-il.pages.dev/privacy` |
| Terms | `https://mifgash-il.pages.dev/terms` and `https://comen-il.pages.dev/terms` | comen-il | `https://comen-il.pages.dev/terms` |
| Contact / support | `https://mifgash-il.pages.dev/contact` and `https://comen-il.pages.dev/contact` | comen-il | `https://comen-il.pages.dev/contact` |
| Account deletion | `https://mifgash-il.pages.dev/delete-account` and `https://comen-il.pages.dev/delete-account` | comen-il | `https://comen-il.pages.dev/delete-account` |

- PR #300 merged on 18 December 2026: on `main` the app links to `https://comen-il.pages.dev` (`PUBLIC_WEB_URL` in `src/lib/config.ts`, associated domains in `app.json`). A build or deploy made before that merge still links to mifgash-il. This pack does not change app URLs.
- The deploy workflow publishes the same build to both Pages projects (`.github/workflows/deploy.yml`). The redirect from mifgash-il to comen-il waits until Google branding verification on 19 December 2026 at 18:48 Israel time; until then mifgash-il keeps serving the app itself.
- Use the comen-il URLs in the store forms: they load now and stay the final host. After the redirect the mifgash-il paths reach the same pages.

Open items found by the audit (none blocks this pack):

1. `eas.json` placeholders above must be filled locally at submit time (do not commit real Apple IDs to this public repo; pass them with `eas submit` prompts or a local-only file).
2. The EAS project is owned by `giladaloni` (`app.json`). Submit from that account.
3. The privacy page (`src/app/privacy.tsx`) already describes phone sign-in, the opt-in updates to the verified number, email and in-app fallback, so the old "פער מול מדיניות הפרטיות" section was removed from `docs/store-listing.md`.

## 2. Listing copy

Hebrew is primary. Limits: Apple name 30, subtitle 30, keywords 100, promo text 170, description 4000, what's new 4000. Google name 30, short description 80, full description 4000. No slash gender forms, no vendor names, and payment is never presented as required.

### 2.1 Hebrew

Name (20):

```text
Comen – מורים פרטיים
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

Keywords, App Store (85):

```text
מורה פרטי,שיעור פרטי,מאמן,לימודים,מוזיקה,ספורט,בגרות,אונליין,הורים,יומן,חינוך,פרונטלי
```

Full description: paste the block under "תיאור מלא" in `docs/store-listing.md` unchanged. It is checked against the shipped features.

What's New, version 1.0:

```text
הגרסה הראשונה של Comen.
• חיפוש מורים, מאמנים ומורים למוזיקה לפי תחום, מקצוע, רמה, אופן המפגש, מחיר ויישוב.
• קביעת מפגש בשעה פנויה מתוך היומן של בעל המקצוע.
• «השיעורים שלי»: ביטול או העברת מועד עד חלון הביטול.
• יומן, רשימת תלמידים קבועים וסיכום שבועי לבעלי מקצוע.
• התחברות בקוד חד-פעמי, ומחיקת חשבון מתוך האפליקציה.
```

### 2.2 English

Name (20):

```text
Comen – Private Tutors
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
Comen connects students and parents with private tutors and coaches for school subjects, music and sport. The app is in Hebrew, right to left.

Search
• By field, subject, level, lesson format, price and town (chosen from a list).
• Formats: online, in person, or at the pro's place.
• Filter by a day that has a free slot.
• Save favorites, and get an alert when a new pro matches a saved search.

Book a lesson
• Each approved profile shows a description, subjects, prices, hours and the contact details the pro published.
• Choose a lesson type, a day and a free slot. Taken slots are not offered.
• "My lessons" lists every lesson; cancel or move it until the pro's cancellation window.

For pros
• A calendar to confirm, decline, cancel or move lessons.
• A private list of regular students, weekly lessons and notes.
• A weekly summary of lessons and free hours.

Updates
• On-device reminders for those who allow notifications.
• Lesson updates go to your verified phone number only after you agree, and you can turn that off in the profile. Otherwise they are sent by email, if you added one, or shown in the app.

After the lesson
• A short rating, shown with a first name only.
• Report a profile, a review or a message, and block a profile.

Payment
Payment is made directly to the pro, outside the app. The app does not process payments and does not require you to set up a payment method.

No ads and no tracking. The town is picked from a list, with no access to the device location. Sign-in uses a one-time code, with no password. You can delete your account inside the app.
```

What's New, version 1.0 (English):

```text
First release of Comen.
• Search tutors, coaches and music teachers by field, subject, level, format, price and town.
• Book a lesson in a free slot from the pro's calendar.
• "My lessons": cancel or move a lesson until the cancellation window.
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
| Name | Yes | User's name, pro display name, name on a lesson, review first name |
| Email Address | Yes | Optional |
| Phone Number | Yes | Sign-in number (required); also the optional published number |
| Coarse Location | Yes | Town picked from a list; no device location |
| Photos or Videos | Yes | Optional profile photo from the gallery |
| Customer Support | Yes | Contact form message |
| Other User Content | Yes | Profile text, booked lessons and notes, reviews, favorites, reports |
| Search History | Yes | Only a search the user saves as an alert |
| User ID | Yes | Account id |
| Device ID | Yes | Push token only, after permission |
| Other Financial Info | Yes | Optional payment link and which methods a pro accepts; no card or bank data |

Not collected: precise location, health, fitness, purchases, contacts, audio, browsing history, crash and performance data, advertising data, sensitive info.

### 3.2 Google Play Data safety

Refreshed from the code on 18 December 2026. The table with a source file per row is "Data safety, Play" in `docs/store-listing.md`.

- Collects data: Yes. Shares data with third parties: No (service providers acting for the app are not sharing). Encrypted in transit: Yes. Deletion on request: Yes (in the app, on the public deletion page and via the contact page). Independent security review: No.
- Ads: No. Tracking, analytics or crash SDKs: none. Advertising ID: not used.
- Account creation: phone number plus a one-time SMS code; no password; every account has a phone.
- Account deletion URL: `https://comen-il.pages.dev/delete-account` (public page: steps, what is deleted, contact link). In the app: Profile, then delete account.

| Type | Collected | Shared | Optional | Purpose | What it is |
| --- | --- | --- | --- | --- | --- |
| Name | Yes | No | Required | App functionality, Account management | User's name, name on a lesson, pro display name, review first name |
| Phone number | Yes | No | Required | App functionality, Account management | Sign-in number; lesson updates to it only after opt-in; numbers a pro publishes or adds to the private list |
| Email address | Yes | No | Optional | App functionality, Account management | Email added for updates, published contact, contact-form reply address, connected Google Calendar account (web only) |
| User IDs | Yes | No | Required | App functionality, Account management | Account id |
| Other actions | Yes | No | Optional | App functionality | Booked lessons (time, type, status, cancel or decline reason), favorites |
| Other user-generated content | Yes | No | Optional | App functionality, Fraud prevention, security and compliance | Profile text, lesson notes, reviews, private-list notes, contact messages, reports |
| Photos | Yes | No | Optional | App functionality | Profile photo from the gallery |
| Approximate location | Yes | No | Optional | App functionality | Town picked from a list; no device location |
| In-app search history | Yes | No | Optional | App functionality | Only a search saved as an alert |
| Other financial info | Yes | No | Optional | App functionality | Payment link, methods a pro accepts, paid mark on a lesson; no card or bank data |
| Other info | Yes | No | Optional | App functionality | Optional gender on a sport profile |
| Device or other IDs | Yes | No | Optional | App functionality | Push token after permission; removed on sign-out |

Updates (confirm, decline, cancel, reminder, opt-in weekly summary): sent as a message to the verified phone only after the user opts in (default off, can be turned off in the profile); otherwise by email if the account has one, else kept in the app. The app never reads device messages, so do not tick "SMS or MMS". Google Calendar writes confirmed lessons into a calendar the user connected and never reads events, so do not tick "Calendar". Content rating: use the IARC answers in `docs/store-listing.md`. Target audience: parents, students and pros; do not select the children's program.

## 4. Screenshot shot-list

Five screens, same order on every device. Capture from the web build against the demo fixtures (no real users): `node scripts/screenshots.mjs --url http://localhost:3000/ --store --out <DIR>`. The script writes `ios-6.7/` (1290x2796) and `android-phone/` (1080x1920) and covers all five rows.

| # | Screen | Show | Caption (Hebrew) |
| --- | --- | --- | --- |
| 1 | Search (home) | List of demo pros with the category chips | מוצאים מורה או מאמן |
| 2 | Pro profile | Photo, subjects, prices, reviews, contact | הפרופיל המלא לפני שמזמינים |
| 3 | Slot picker | Lesson type, day, free hours | בוחרים שעה פנויה |
| 4 | My lessons | Next lesson, confirmed status | כל השיעורים במקום אחד |
| 5 | Pro availability | Weekly hours, lesson types, booking rules | יומן שבועי לבעלי מקצוע |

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
Comen connects students and parents with private tutors and coaches in Israel. The interface is Hebrew, right to left. There is no password: sign-in is a phone number plus a 6-digit SMS code.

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
- [ ] The privacy, terms, contact and delete-account URLs from "Public URLs" load and show the current copy. Re-read `/privacy` against section 3 and fix any gap.
- [ ] Live public search shows only the expected demo and approved profiles.

Accounts and secrets

- [ ] Make this repo private first: GitHub, Settings, General, Danger Zone, "Change visibility". Check that Cloudflare Pages and the GitHub Actions secrets still work afterwards (the deploy workflow, `pr-checks.yml`).
- [ ] Create or refresh the store-review logins with `npm run seed:store-review` (reads local secrets; prints no codes). Keep the output in the private repo's `docs/store-review-login.md`, never here.
- [ ] Only after the repo is private, rotate the `sms_test_otp` map: give each store-review phone a new random 6-digit code in the auth SMS provider settings, update the private document, and confirm a real phone still receives a real code. Do it again after Apple and Google finish review, by removing the reviewer phones from the map.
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
