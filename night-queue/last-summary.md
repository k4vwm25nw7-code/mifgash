# Night queue 2026-12-16 06:30 (Asia/Jerusalem)

## 00c-empty-service-name (13 min, success, claude)
Status: success, engine: $e, turns: 22, cost: $0.648738, 13 min

I removed the prefilled placeholder from the service name field, merged the PR, and the deploy succeeded.

**What changed:** The service name field now starts empty with no placeholder text in every category. Before, it showed "אימון אישי" or "שיעור פרטי" in the services editor on the availability page (label "שם"), and "השם שיופיע ללקוחות" in the become-pro wizard (label "שם השירות"). The two screens use separate fields, so I changed both. The name is still required: adding a service without one shows "יש לתת שם לשירות". I added checks to the fitness e2e test that, in both places, the field is empty, has no placeholder, and shows that error when you try to add a service without a name.

- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/166, "Empty service name field"
- **Merged:** yes (squash). The repo runs no automatic checks on PRs, so I merged on the local results below.
- **Migration:** none.
- **Tests:**
  - Typecheck passes.
  - Lint shows 0 errors and 1 warning; the same warning is on main, in `src/app/(tabs)/index.tsx`.
  - Unit tests: 532 of 532 pass.
  - Playwright (`fitness.spec.mjs` and `tutor-edit.spec.mjs`): 11 of 11 pass.
  - The secret scan is clean.
  - I didn't run the RLS tests, since there's no migration.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded.
- **Live search:** it lists 14 tutors, which matches the 13 demo tutors plus "בדיקה בדיקה". I confirmed "בדיקה בדיקה" is in the list but didn't check the other 13 one by one.
- **Test users:** `cleanup:test-users` deleted 0.

Nothing is left open.

## 00d-collapsible-sections (70 min, success, claude)
Status: success, engine: $e, turns: 53, cost: $2.2160150000000005, 70 min

ader shows the title, a one-line summary of what is saved, and a chevron. Summary examples: `א׳–ה׳ 06:00–21:00 · שישי ושבת סגור`, `4 סוגים · החל מ-₪100`, `5 ימי חופש`, `אישור ידני · עד 30 ימים מראש · ביטול עד 24 שעות לפני`.
- **Opening:** tapping the header opens the same editing as before. Several sections can be open at once, and nothing is saved between visits. The section opens with a fade and rise using the project's existing animation, and the chevron turns. The header is a button that reports its open state. I checked the layout in RTL with screenshots.
- **Opened automatically:**
  - If weekly hours or lesson types are empty, that section opens on arrival, since a pro can't be booked without them.
  - No link pointed at a single section, so I added one: `/availability?section=hours,types,off,rules` opens the sections it names. The screenshot script uses it.
  - Validation errors only appear after pressing a button inside an open section, so a section with an error is already open.
- **become-pro wizard:** left as is. It doesn't share these components; it only links to `/availability`.
- **Tests:** I added unit tests for the summary text and open/close logic, and updated the `tutor-edit` and `fitness` Playwright specs to open a section before using it. No migration.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/167 (title "Collapsible sections on availability screen")
**Merged:** yes, squash-merged. No migration, and the repo has no CI checks on PRs, so the merge rested on the local results below.
**Migration applied:** none needed.

**Tests**
- `tsc` and lint: clean, apart from one warning that was already there in `index.tsx`.
- `npm test`: 544 passed, 0 failed.
- Playwright, Chrome only, `--workers=1`: `tutor-edit`, `fitness` and `tabs` all passed (15/15). The config has no WebKit project, so WebKit wasn't run.
- `test:rls`: 219 passed, 0 failed. The first attempt hit the time limit and was stopped; the second run finished.
- `expo-doctor` 20/20, iOS and Android prebuild and export, and the secret checks all passed.

**Deploy:** "Deploy to Cloudflare Pages" on main succeeded. Live search shows "נמצאו 14 מורים": the 13 demo tutors plus "בדיקה בדיקה" (502eec57…), and nothing else.

**Cleanup:** `cleanup:test-users` deleted 128 users. Most of them were likely left by the RLS run that was stopped before it could clean up.

**Open:** nothing blocking. On a phone, the booking-rules summary gets cut off with an ellipsis on the collapsed card.

## 00e-rename-dashboard (5 min, success, claude)
Status: success, engine: $e, turns: 19, cost: $0.4942596, 5 min

I renamed the pro tab and dashboard screen from "לוח אישי" to "לוח ניהול" and merged the change. The site is redeployed, but the email wording isn't live yet, because the email function wasn't redeployed.

**What changed**
- **Tab bar and screen title:** both now say "לוח ניהול". The signed-out sign-in prompt said "לוח המורה"; it now says "לוח הניהול".
- **Tutor emails:** the button and link line said "לוח הבקרה", a different name for the same screen. I changed them to "לוח הניהול" so the emails match the tab. The brief didn't mention "לוח הבקרה", so I made this call myself.
- **Other copy:** updated the unit and Playwright tests, the screenshot script, and `store/listing.md`. I also added a unit test that checks the new email link text.

**Result**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/168
- **Merged:** yes, squash. The repo runs no checks on PRs, so I merged on my local test results.
- **Migration:** none.
- **Tests:**
  - Typecheck passed.
  - Lint has 0 errors and 1 warning, which was already there in `src/app/(tabs)/index.tsx`, a file this change doesn't touch.
  - Unit tests: 544 of 544 passed.
  - Tab-bar Playwright tests (`tests/e2e/tabs.spec.mjs`): 4 of 4 passed.
  - I didn't run the full Playwright suite or the RLS tests.
- **Deploy:** "Deploy to Cloudflare Pages" succeeded on main, and the live `/dashboard` page shows "לוח ניהול".
- **Live search:** 14 approved tutors, which is the 13 demo tutors plus "בדיקה בדיקה" (502eec57…), and nothing else.
- **Test users:** `cleanup:test-users` deleted 0.

**Still open:** until `send-tutor-notices` is redeployed (`supabase functions deploy send-tutor-notices`), tutor emails will keep saying "לוח הבקרה". This is the same follow-up left after PR #157, and it's listed in the PR's test plan.

## 00f-pro-dedupe (8 min, success, claude)
Status: success, engine: $e, turns: 25, cost: $1.0316428, 8 min

Each pro feature now has one way in. PR #169 is squash-merged and deployed.

**What changed**
- **לוח ניהול:** the "זמינות ויומן" card that was always there is gone. A setup link to זמינות shows only while services or weekly hours are missing (for example "עוד לא הגדרת סוגי שיעורים ושעות") and disappears once both are set. New pure helper `availabilitySetupTitle` in `domain.ts`, with unit tests.
- **לוח ניהול when loading fails:** I removed the extra "לפרופיל המורה" button. The page keeps "נסו שוב", and the profile form is still reached from the "פרופיל המורה שלי" row in the פרופיל tab.
- **Tutor profile form (`/become-tutor`):** the "זמינות ויומן" card is gone. The "הצעדים הבאים" checklist shown after the first save stays, since it's a one-time setup step.
- The Hebrew audit table (feature, entry points before, the one kept) is in the PR description.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/169
**Merged:** yes. The branch has no CI checks configured, so the merge rests on the local checks below.
**Migration:** none.

**Tests**
- Typecheck passed; lint had 0 errors (1 old warning in `index.tsx`).
- Unit tests: 545/545 passed.
- Playwright, `tutor-edit` and `tutor-students` specs: 12/12 passed. I changed the failed-load test because it expected the removed button, and the new-tutor test now checks that the setup link opens זמינות.
- I didn't run the RLS tests because there is no migration.

**Deploy:** "Deploy to Cloudflare Pages" on main succeeded. Live search shows 13 demo tutors plus "בדיקה בדיקה" (502eec57…) and nothing else. Test-user cleanup found nothing to delete.

**Open:** the last screen of the become-pro join wizard still has two cards, "היומן והשעות" and "עריכת הפרופיל". I kept them as part of one-time onboarding: that screen is seen once and opens above the tabs, so removing them would leave it with only the back button. Say if you want them gone too.

## 00g-join-as-pro-wording (8 min, success, claude)
Status: success, engine: $e, turns: 19, cost: $0.6137418000000001, 8 min

I renamed the tutor-only join wording, merged it, and the deploy to Cloudflare Pages succeeded.

**What changed**
- **Profile row:** the title is now "מלמדים או מאמנים?" with the subtitle "הצטרפות כבעלי מקצוע". The graduation-cap icon is replaced by `add-circle-outline`. The icon set in the app has no briefcase or sparkle, so I picked the most neutral icon already in it rather than changing the font.
- **Buttons on the dashboard and availability empty screens:** "הצטרפות כבעלי מקצוע".
- **Join form (`/become-tutor`):** the title is "הצטרפות כבעלי מקצוע", the subtitle is "מלמדים או מאמנים? ההצטרפות לוקחת כמה דקות", and the sign-in prompt is "כדי להצטרף כבעלי מקצוע יש להתחבר.".
- The search empty states, footer, landing page and emails didn't use the old wording, so they're unchanged.
- I updated the three affected e2e specs (tabs, booking, tutor-edit).

**Results**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/170
- **Merged:** yes, squash. The repo runs no CI on pull requests, so my local runs were the only checks.
- **Migration:** none.
- **Tests:** typecheck is clean. Lint has 0 errors and 1 warning, which was already there in `(tabs)/index.tsx`. Unit tests pass 545/545 and the Playwright specs pass 16/16.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded.
- **Live search:** 14 approved tutors: the 13 demo tutors plus "בדיקה בדיקה" (502eec57…), and nothing else.
- **Test-user cleanup:** ran it; it deleted 0 users.

**Still open:** the two empty-screen titles still say "עדיין אין לך פרופיל מורה.", and the existing tutor's join-form title is still "פרופיל המורה שלי". Both fall outside the join wording, so I left them alone.

## 00h-contact-copy (6 min, success, claude)
Status: success, engine: $e, turns: 29, cost: $0.7302806000000001, 6 min

I simplified the contact form, merged it and deployed it to the live site.

**What changed**
- **Intro removed:** the paragraph at the top of the "יצירת קשר" card is gone, and the card now starts directly with "נושא הפנייה". The title, subtitle and the rest of the form are unchanged.
- **Question mark fixed:** the placeholder now reads "במה אפשר לעזור?" with the question mark at the end. The library that renders the app on the web lets the browser pick each text field's direction, and an empty field defaulted to left-to-right. I set only the message field to right-to-left. I checked the result in Chrome and WebKit.
- **Test added:** the contact test now checks that the paragraph is gone and that the message field is right-to-left.

**Results**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/171
- **Merged:** yes (squash). The repo has no CI checks for this branch, so the merge rests on the local checks below.
- **Migration:** none.
- **Tests:**
  - Typecheck passes.
  - Lint shows 0 errors and 1 warning that was already on main.
  - Unit tests: 545/545 pass.
  - Contact Playwright spec: 1/1 pass in Chrome. The Playwright setup only runs Chrome, so WebKit was a one-off manual check.
  - Web, iOS and Android exports build, and the secret checks pass.
  - I didn't run the RLS/DB tests because there's no migration.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded. On the live site the paragraph is gone and the field is right-to-left.
- **Live search:** 14 approved tutors, the 13 demo tutors plus "בדיקה בדיקה" (502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa) and nothing else.
- **Cleanup:** `cleanup:test-users` found 0 users to delete.

Nothing is left open.

Queue empty.
