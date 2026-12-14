# Mifgash technical-gap audit (Dec 14, 2026)

Scope: every place where the UI/copy promises something the system doesn't do, or a flow is half-wired.
Method: two independent read-only audits (Claude Code opus, Cursor composer-2.5) with the same brief, plus read-only live checks via the Supabase Management API and the anon REST endpoint. Engine column: C = Claude, K = Cursor, L = live check.

## Live backend snapshot (2026-12-14 ~09:05 IST)
- pg_cron: send-lesson-reminders (*/30), send-tutor-notices (*/10), cleanup-stale-test-users (hourly): all active, 165 runs in the last 24h, all succeeded; pg_net responses 200.
- Edge functions deployed and ACTIVE: contact, send-lesson-reminders, send-tutor-notices, unsubscribe-tutor-alert (matches supabase/functions).
- Function secrets set (names only): CRON_SECRET, PUSH_SENDER_ENABLED, NOTICE_EMAIL_ENABLED, SMTP_USER, SMTP_PASS, CONTACT_TO (+ Supabase defaults).
- Outboxes: tutor_cancel_emails has 1 row claimed and never sent (booking to a demo tutor, which has no login email, so nothing to deliver; but it is indistinguishable from a failed send). tutor_alert_emails and contact_messages empty.
- push_tokens: 0 rows, so no device can receive a lesson reminder today; lesson_reminders_sent: 0 rows ever.
- Bookings: 2 pending + 1 cancelled, all to DEMO tutors (made Dec 13 ~22:36 IST); nobody can ever answer them.
- Anon REST tutors: 13 rows, all is_demo, all approved. No test tutor visible.

## Known, fixed by other workers (not repeated below)
- T-55 tutor approval email; T-56 admin alert on new tutor signup; T-57 slow/hanging tutor photo upload.

## Critical
1. **Tutor is never told about a new booking request (or an auto-confirmed lesson, or a reschedule request).** [C, K, L] bug, fix
   - Evidence: book.tsx:141,231 and tutor.tsx:782 say "הבקשה נשלחת למורה לאישור"; create_booking/book_slot (0017, 0026) write no outbox; only outboxes are tutor_cancel_emails (0026) and tutor_alert_emails (0030). Live: 2 pending requests unanswered since Dec 13.
   - Fix: outbox row on every new booking (pending or confirmed), drained by send-tutor-notices with a Hebrew RTL email to the tutor.

## High
2. **Family isn't told when the tutor confirms or declines.** [C, K] bug, fix
   - Evidence: _set_booking_status (0026:42-48) only updates the row. Fix: family-side outbox, email to the family's parent logins (and the linked child), same recipients as reminders.ts recipientsFor.
3. **Family isn't told when the tutor cancels, reschedules, or deletes the tutor account; the card has no wording for a tutor-side cancel.** [C, K] bug, fix
   - Evidence: tutor/admin cancel sets cancel_reason null, no outbox (0026:57-58); delete-account.tsx:29 promises "יראו אותם כ«בוטל»" only; BookingCard.tsx:38-41. Fix: tutor_cancelled / tutor_account_deleted reasons + family outbox (same as #2).
4. **Student reschedule isn't sent to the tutor; old lesson shows "בוטל".** [C, K] bug, fix
   - Evidence: my-bookings.tsx:382 "בקשת ההעברה נשלחה"; reschedule_booking passes p_queue_notice=false. Fix: the new booking is covered by #1; link old/new (rescheduled_from) and label "הועבר".
5. **Demo tutors take real bookings that nobody will ever answer.** [L] needs Gilad's product decision
   - Evidence: the 13 is_demo tutors are bookable on live; 3 real bookings exist on them. Options: block booking on demo tutors with a "פרופיל לדוגמה" note, or remove demo tutors once real ones join.
6. **Lesson reminders never reach web users (the main platform).** [C, K, L] needs Gilad's product decision
   - Evidence: src/lib/push.ts is a no-op on web; send-lesson-reminders is Expo push only; live push_tokens = 0. Fix option: email reminders (free, existing SMTP) via the same cron + lesson_reminders_sent.
7. **Contact form says "הפנייה נשלחה" even when the mail failed; nothing retries; no admin inbox.** [C, K] bug, fix
   - Evidence: contact/index.ts:114-120,133-135 returns 200 with sent_at null; contact.tsx:89. Fix: retry unsent contact_messages from the send-tutor-notices cron.
8. **Rejected tutor is stuck.** [C, K] partly bug, partly product decision
   - Evidence: become-tutor.tsx:97 says to contact the admin but has no /contact link; no rejection reason; saving keeps status rejected (api.ts:144); admin lists only pending (api.ts:608). Bug part: add the /contact link. Decision: should editing send the profile back to review, and should a reason be stored/emailed?
9. **Admin can't manage approved or rejected tutors; reject is one tap with no confirmation.** [C, K] needs Gilad's product decision (confirmation is a small bug fix)
   - Evidence: admin.tsx:154-188 shows only pending + read-only bookings; admin.tsx:181-185 rejects immediately.

## Medium
10. **Claimed-then-failed emails are never retried** (cancel and alert outboxes). [C, K, L] bug, fix — send-tutor-notices/index.ts:77-80 continue after claim; fix: release claim (claimed_at = null) on send failure, mark undeliverable rows.
11. **Alert unsubscribe fires on any GET (mail link scanners can unsubscribe).** [C] bug, fix — unsubscribe-tutor-alert/index.ts:10-17; fix: GET shows confirm, POST unsubscribes; List-Unsubscribe headers.
12. **"My alerts" hides errors**: load failure shows "אין התראות שמורות", delete failure is unhandled. [C] bug, fix — profile.tsx:71,78-85.
13. **Pending requests never expire; past ones show "ממתין לאישור" forever and block the slot.** [C] needs Gilad's product decision.
14. **A listed tutor can delete every lesson type/hour and stay listed; approval doesn't check hours.** [C] needs Gilad's product decision.
15. **Pending tutor isn't told what approval needs (a lesson type).** [C] bug, fix — become-tutor.tsx:95, dashboard.tsx:54; rule only in admin.tsx:99-102.
16. **Admin bookings list loads every booking, read-only, no admin cancel.** [C, K] needs Gilad's product decision — admin.tsx:25,199.
17. **"לשינוי יש לפנות למורה" is a dead end when the lesson is pending or the tutor gave no contact.** [C] needs Gilad's product decision — my-bookings.tsx:489,132-133.
18. **Tapping a reminder push does nothing; permission asked right after sign-in.** [C] bug, fix (native only) — no notification-response listener in src/; auth.tsx:69.
19. **Native push registration fails silently.** [K] bug, fix — push.native.ts:22-40 empty catch.
20. **Booking success text promises payment/contact details that may not exist.** [C] bug, fix — book.tsx:139 vs my-bookings.tsx:133.
21. **Contact section title "מוצגים לכולם" vs hint "לאחר אישורו".** [K] bug, fix (copy) — become-tutor.tsx:638.
22. **Admin accounts can't book lessons.** [K] needs Gilad's product decision — book.tsx:82-87.

## Low
23. Approved tutors change name/bio/photo without review, though terms.tsx:15 says profiles are approved manually. [C] decision.
24. Tutors aren't told about new reviews; no way to report a review. [C] decision.
25. Favorites of unlisted tutors disappear silently (api.ts:530). [C] decision.
26. Pending tutor's share link shows "לא מצאנו את המורה" to visitors (copy already warns, dashboard.tsx:503). [K] low.
27. Terms promise admin removal of profiles/reviews/accounts; only scripts/SQL exist (terms.tsx:44). [K] decision.
28. Admin can't also be a tutor; demoting a tutor has no tooling (0001:98, nav.ts:31). [C, K] decision.
29. Login copy promises a magic link that Expo Go can't open (LoginForm.tsx:101). [K] low.

## Counts
Critical 1 · High 8 · Medium 13 · Low 7 (29 items, plus 3 known).

## Fix log
- #1 fixed: PR #99 (eaf8fd0), migration 0039 applied, send-tutor-notices deployed. Writer Cursor, reviewer Claude (2 rounds).
- #2 and the tutor/admin-cancel part of #3 fixed: PR #100 (ab8b570), migration 0040 applied, function deployed. Writer Cursor, reviewer Claude (2 rounds). Still open from #3: tutor reschedule and tutor account deletion send the family nothing; card has no tutor-cancel wording.
- #4 partly fixed by #99 (the reschedule's new booking now emails the tutor). Old/new linking and the "הועבר" label are still open.
- #8 bug part, #12, #21 fixed: PR #102 (f3c48c4). Writer Claude, reviewer Cursor.
- #10 fixed: PR #103 (89e4025), function deployed. Writer Cursor, reviewer Claude.
- #9 fixed: PR #105 (c6277c9) confirmation sheet before rejecting a tutor. Writer Claude, reviewer Cursor (2 rounds).
- #7 fixed: PR #106 (402b22b), migration 0041. Contact form says "saved, will be sent soon" when delivery failed, cron retries unsent messages. Writer Cursor, reviewer Claude (2 rounds).
- #11 fixed: PR #107 (f720599) + #108 (ecb8db8, CORS x-client-info). GET only redirects to /unsubscribe, button POSTs; List-Unsubscribe headers. Writer Cursor, reviewer Claude (2 rounds); e2e 2/2 on live.
- Retry cap fixed: PR #110 (f8ddae9), migration 0042. Outbox rows stop after 8 failed attempts (failed = attempts >= 8 and sent_at is null). Writer Cursor, reviewer Claude.
- #20 fixed: PR #109 (b150e8a) booking success text no longer promises payment/contact details (copy only).
- #3 wording and #4 partial: PR #111 (48bf405), migration 0043. cancel_reason tutor_cancelled / rescheduled, card labels "בוטל על ידי המורה" / "הועבר למועד אחר". Writer Cursor, reviewer Claude (2 rounds).

### Still open
- #3: no family email on tutor reschedule or tutor account deletion.
- #4: old lesson is not linked to the new one (no rescheduled_to column / "הועבר ל..." with the new time).
- #15 decision, #18 (pending tutor not told approval needs a lesson type; copy was just chosen by Gilad, left), #19 (native push registration fails silently, needs a device), and all items marked "needs Gilad's product decision".
- Known weak spots: a row claimed by a function that is killed mid-send stays claimed (no stale-claim reclaim); the cancel and approval blocks of send-tutor-notices still return/skip without releasing claims on a bookings-fetch or getUserById error.
