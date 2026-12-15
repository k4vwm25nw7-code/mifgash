# Night queue 2026-12-15 18:52 (Asia/Jerusalem)

## 10-hero-icon-position (32 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 32 min

I'll start from the hero layout and the phase 2 notes, then enlarge the handshake so the side gaps match the title's right margin.The title already sits about 6% in from the edge. I'll grow the handshake in that same flex gap so the left side and the space before the title match it, then check the phone widths.The layout measurements passed; the spec failed because the scroll never reached the collapsed header, and one width read a box before layout settled. I'll tighten that test.The home handshake is larger and sits in the same inset as the title "קל לקבוע" on both sides. The title does not move, the art keeps its aspect ratio and stays vertically centered, and the hero grows only enough to stay clear of the search pill.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/159  
**Merged:** yes (squash; no migration, no failing checks)  
**Migration:** no  
**Deploy:** success — [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49600841262) on main (`1d51b38`)

**Tests:** `tsc` and lint passed. Unit tests 496 passed, 0 failed. Playwright: hero illustration 3/3 (375, 393, 430), browse 6/6, fitness 3/3. WebKit matched the same 24px margins. No RLS run (no migration).

**Live search:** 14 approved profiles — 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted 0 users.The home handshake change is on main and live. [PR #159](https://github.com/k4vwm25nw7-code/mifgash/pull/159) was squash-merged, and the Cloudflare deploy succeeded.

The earlier Playwright failures were from the spec scrolling before the list finished loading. After that fix, the hero checks passed at 375, 393, and 430. Public search shows the 13 demo tutors plus "בדיקה בדיקה".

## 11-lesson-marking (50 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 50 min

I'll start by reading the proposal and the existing payment-marking flow so the new lesson status fits the current patterns.The mark stays optional and private to the tutor: bookings keep the existing payment RPC, and regular lessons get a new table so the status machine and entry policies stay as they are.The mark function’s “no entry yet” path can read an unassigned row. I’ll make that check explicit before applying the migration.Tutors can optionally mark a finished lesson as paid in cash, Bit, or PayBox, or as a no-show. Unmarked stays the default.

App bookings go through the existing `set_booking_paid` path. Bit and PayBox still show to the family. Cash and a no-show are stored in a new tutor-only table and do not change the booking status. Regular lessons use a new `tutor_lesson_marks` table and `set_lesson_mark`. The chips show on the dashboard for a finished lesson and on past lessons on the student card.

- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/160
- **Merged:** yes (squash). The migration adds tables and RLS only, and leaves existing policies, auth, and the booking status machine unchanged.
- **Migration:** yes. `0061_lesson_marks` is recorded. A second `db:apply` applied nothing.
- **Tests:** `tsc` and lint passed. Unit tests 498 passed, 0 failed. RLS 213 passed, 0 failed. Playwright `lessons.spec.mjs` 10 passed and `tutor-students.spec.mjs` 2 passed.
- **Deploy:** succeeded. [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49612080684) on main.
- **Live search:** 13 demo tutors plus בדיקה בדיקה (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`), and no one else.
- **Cleanup:** `cleanup:test-users` deleted 0 users.
- **Open:** nothing.The live database tests and the production deploy both finished successfully.

RLS tests: 213 passed, 0 failed. Deploy to Cloudflare Pages on main completed in about 3 minutes: https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49612080684

## 12-month-summary (21 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 21 min

I'll start by reading the proposal and the current dashboard/month-stats code so the monthly summary matches the spec.The proposal wants one Israel-month screen that mixes app bookings and regular lessons, with income and unmarked rows. I'll look at how marks and the dashboard already work.The month summary can be computed from bookings, regular lessons, and the existing payment marks. I'll extend that counting and put it on the dashboard with a month switcher.The month title belongs with the other Israel-time helpers so the unit tests can load it. I'll move it there.The month list and the history card were both exposing the same “סימון השיעור” control, so the history test matched two of them. I’ll give the summary row its own name.The tutor dashboard now has a monthly summary. It is on main and deployed.

**What changed.** One Israel month on the tutor dashboard counts app bookings and regular lessons together: lessons, students, no-shows, and cancellations. The shekel total uses each lesson type's price. A lesson with no type is counted under "בלי מחיר" and is left out of the sum. "סומן כשולם" is what was marked cash, Bit, or PayBox. Ended lessons that are still unmarked are listed on the same screen and can be marked there. A month switcher moves back through earlier months. No schema change.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/161  
**Merged:** yes. No migration, and the pull request had no failing checks.  
**Migration applied:** no.

**Tests:** `tsc` and `expo lint` passed. Unit tests: 504 passed, 0 failed. Playwright: `lessons.spec.mjs` 10 passed, `tutor-students.spec.mjs` 2 passed. No RLS run, because there was no migration.

**Deploy:** "Deploy to Cloudflare Pages" on main succeeded (run 49616833332). Public search shows 14 tutors: the 13 demo tutors and Gilad's profile "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted 0 users.

**Open:** nothing.

## 13-punch-card (48 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 48 min

I'll start by reading the proposal and the existing student-card code so the punch-card counter matches the spec and current patterns.Section 3 is a manual punch-card on the regular student card. I’ll look at the student card, the display-only packages, and how similar tutor-only writes are locked down.The counter stays manual: a private balance on the student, changed only with plus, minus, and a new card. I’ll reuse a lesson-type package as the starting size when there’s a single match.A regular student card now has an optional punch counter the tutor steps by hand. Attendance does not change it, and no payment method is required.

- The line reads **נשארו 2 מתוך 10** (singular when one remains), with **+** / **−**, **כרטיסייה חדשה** (back to the full size), and remove.
- A short hint appears at 1 or 0. When 2 or fewer remain, that student is also listed on the month summary.
- The starting size is a display-only lesson package only when one size fits.
- `punch_size` and `punch_remaining` are nullable. Writes go only through `set_student_punch`. Existing `tutor_students` policies are unchanged.

PR: https://github.com/k4vwm25nw7-code/mifgash/pull/162  
Merged: **yes** (additive columns and RPC only; no pull-request checks were configured, and the tests below passed).  
Migration: **yes** — `0062_student_punch` is in `schema_migrations`. A second `db:apply` applied nothing.

Tests: `tsc` pass, `expo lint` pass, `npm test` **510 pass / 0 fail**, RLS **218 pass / 0 fail**, Playwright `tutor-students` **3 pass / 0 fail**.  
Deploy to Cloudflare Pages on main: **success** (run 49626690727).  
Public search: **14** tutors — the 13 demos plus **בדיקה בדיקה** (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted **0** users. Nothing left open.The live RLS suite finished successfully: **218 passed, 0 failed**, including the punch-card cases. That result is already in the merged pull request.

## 14-whatsapp-drafts (23 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 23 min

I'll start by reading the proposal and the WhatsApp-draft section, then implement the dashboard button that opens a prefilled Hebrew message.The draft is a dashboard button that opens WhatsApp with a ready Hebrew message. I'll look at the existing link helper, dashboard, and how student phones are stored.The branch is already on the latest main. I'll add the draft text and the dashboard button that opens WhatsApp only when a phone is saved.WhatsApp drafts are on the dashboard for regular students. A pro opens a prefilled Hebrew message for tomorrow's lesson, a cancellation, or a move, then sends it themselves.

The date and time are Israel time, and the name is the student's. On the web the button is a `wa.me` link; in the app it is `whatsapp://`. A parent number is used when one is saved, otherwise the student's number. With no saved number the WhatsApp button is hidden and the same text can be copied. App bookings have no student phone, so they stay on the existing email notices.

- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/163
- **Merged:** yes (squash). No migration, and the PR had no required checks.
- **Migration applied:** no
- **Tests:** `tsc` and `expo lint` clean. Unit tests 522 passed. Playwright `tutor-students` 4 passed on Chrome and 4 passed on WebKit.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded (run 49631348332).
- **Public search:** 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) and nothing else. `cleanup:test-users` deleted 0 users.WhatsApp drafts for pros are merged and live.

https://github.com/k4vwm25nw7-code/mifgash/pull/163

The dashboard opens a prefilled Hebrew WhatsApp message for tomorrow's lesson, a move, or a cancellation. The pro sends it. With no saved phone, that button stays hidden. Deploy to Cloudflare Pages on main succeeded, and public search still shows the 13 demo tutors plus "בדיקה בדיקה".
