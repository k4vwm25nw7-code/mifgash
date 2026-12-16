# Sign-in for Apple and Google app reviewers

Gilad approved the live auth change on 16 Dec 2026: add the review phones to
`sms_test_otp` and change nothing else. `node scripts/seed-store-reviewer.mjs`
does that. It also seeds the two logins below. The 6-digit codes are only in
the Supabase auth config (project `splafkvueovbfavyllfd`, Authentication →
Phone → Test Phone Numbers and OTPs). They are not in this repo. Copy each
code into the store console notes yourself. Do not paste it into git, CI logs,
or the Actions job summary.

The app has no password. Email sign-in sends a 6-digit code and a magic link
to the inbox (`signInWithOtp` / `verifyOtp({ type: 'email' })`). There is no
fixed email code. The pro login's address is `store-review-pro@example.com`.
That mailbox does not receive mail, so reviewers sign in to both accounts with
the test phones. No SMS is sent for those numbers.

The phone form is shown only when the store build has
`EXPO_PUBLIC_WHATSAPP_AUTH=true`. The flag name is unchanged; it turns on SMS
phone sign-in. It is off in every deployed environment today. Without it,
reviewers see email sign-in only and cannot use the test phones.

Both phones are Israeli mobiles the app accepts (`050-9990040`,
`050-9990041`). In the auth config they are stored without a plus:
`972509990040` and `972509990041`.

| Account | What the reviewer sees | Sign-in | Public search |
| --- | --- | --- | --- |
| Student | profile name נועה לוי | `050-9990040` | n/a |
| Pro | יעל מזרחי, approved, lesson types and Sun–Thu 16:00–20:00 | `050-9990041` | hidden (`tutors.is_test`) |

`npm run cleanup:test-users` and the hourly cron do not delete these logins.
The pro row is approved and is not a demo, and it is excluded from browse the
same way throwaway test tutors are. Live public search stays the 13 demo
tutors plus tutor `502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`.

Payment is optional. The pro profile accepts cash and has no payment link.

## Text for App Store Connect and Play Console

Paste the English block into App Store Connect (App Review Information →
Sign-in required) and into Play Console (App content → App access). Fill in
the two codes from the Supabase test-OTP map before you submit. The Hebrew
block is the same steps, for someone working in Hebrew.

### English

> Sign-in is required. The app is in Hebrew, right to left, and has no password.
>
> The installed build must offer "כניסה עם מספר טלפון". On that screen enter the
> phone number, tap "שליחת קוד התחברות", enter the 6-digit code, and tap
> "התחברות". No SMS is sent.
>
> Student (search, favorites, lessons): phone 050-9990040, code `<code for 972509990040>`.
> The profile name is נועה לוי.
>
> Pro (dashboard and availability): sign out from the profile tab, then sign in
> with phone 050-9990041, code `<code for 972509990041>`. The profile name is
> יעל מזרחי. This pro does not appear in public search.
>
> Email sign-in ("כניסה במייל") emails a one-time code. There is no password and
> no fixed email code. Use the phones above.

### Hebrew

> נדרשת התחברות. הממשק בעברית, מימין לשמאל, ואין סיסמה.
>
> במסך «כניסה עם מספר טלפון» מזינים את המספר, לוחצים «שליחת קוד התחברות»,
> מזינים את הקוד בן 6 הספרות ולוחצים «התחברות». לא נשלחת הודעת SMS.
>
> תלמיד (חיפוש, מועדפים, שיעורים): מספר 050-9990040, קוד `<הקוד של 972509990040>`.
> שם הפרופיל: נועה לוי.
>
> מורה (לוח ניהול וזמינות): יוצאים מהחשבון בלשונית פרופיל, ונכנסים עם המספר
> 050-9990041, קוד `<הקוד של 972509990041>`. שם הפרופיל: יעל מזרחי. הפרופיל
> לא מופיע בחיפוש הציבורי.
>
> «כניסה במייל» שולחת קוד חד-פעמי לתיבה. אין סיסמה ואין קוד מייל קבוע. השתמשו
> במספרים למעלה.

## Notes

- A test number never reaches the SMS provider, so it does not show whether
  delivery works. Test that separately with a real phone.
- Do not add the codes to tests, the repo, or app copy.
- WhatsApp is not used for the sign-in code.
