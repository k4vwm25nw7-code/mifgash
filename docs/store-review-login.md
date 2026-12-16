# Sign-in for Apple and Google app reviewers

App Review and Google Play review need a way to sign in without access to a
real phone or inbox. Supabase Auth supports **test phone numbers with a fixed
OTP**: for a listed number it sends nothing (no SMS, no Twilio cost) and
accepts only the configured code. This works for the phone sign-in
(`signInWithOtp({ phone, options: { channel: 'sms' } })` +
`verifyOtp({ type: 'sms' })`), because the test number check runs before the
provider is called.

**Status: not configured.** Nothing below has been applied to the live
project. Each step needs Gilad's approval first, because it changes live auth
settings.

## Steps (after approval)

1. Pick a number that cannot belong to a real person and that the app accepts
   (an Israeli mobile, `05X-XXXXXXX`). Use a reserved-looking one such as
   `050-0000001`, stored by Supabase as `972500000001`.
2. Pick a 6-digit code that is not trivial (not `123456`) and keep it out of
   the repo. It goes only into the store consoles' review notes.
3. Supabase dashboard → project `splafkvueovbfavyllfd` → **Authentication** →
   **Sign In / Providers** → **Phone** → **Test Phone Numbers and OTPs**: add
   `972500000001=<code>` and set **Test OTPs valid until** to a date just after
   the expected review (for example 30 days ahead). Save.
   (Management API equivalent: `PATCH /v1/projects/{ref}/config/auth` with
   `sms_test_otp` and `sms_test_otp_valid_until`; do not script it without approval.)
4. The store build must have `EXPO_PUBLIC_WHATSAPP_AUTH=true` in its EAS
   profile, otherwise the app shows email sign-in only. The flag name is
   unchanged; it now turns on SMS phone sign-in. Today the flag is off in
   every deployed environment.
5. Sign in once yourself with the test number in that build. The first sign-in
   creates the login (a family of one, like any new user). If the review should
   show a tutor account, make it a tutor and fill its profile through the app,
   then approve it in `/admin`; keep it out of public search unless review
   needs it.
6. Review notes for App Store Connect (**App Review Information → Sign-in
   required**) and Google Play Console (**App content → App access**):

   > The sign-in screen shows "כניסה עם מספר טלפון". Enter 050-0000001 and tap
   > "שליחת קוד התחברות". Enter the code `<code>` and tap "התחברות". No message is sent.

7. After review: remove the test number, or let it expire, and delete the login
   if it is no longer needed (`/delete-account` while signed in as it).

## Email fallback

If phone sign-in is not enabled in the store build, reviewers need a real inbox,
because email codes have no fixed-code setting. Prefer the test phone above.

## Notes

- A test number never reaches Twilio, so it does not show whether SMS
  delivery works. Test that separately with a real phone.
- Do not add the test number or code to tests, the repo or app copy.
- WhatsApp is not used for the sign-in code. It stays for notifications only.
