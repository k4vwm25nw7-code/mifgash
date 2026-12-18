I read the code and wrote the plan below. I didn't change anything in the repo, and none of the plan has been run or tested yet. A few decisions in it you may want to check first:

- **Shared validation is a copy, not an import.** `src/lib/contact.ts` is copied byte for byte into the function folder, and a unit test fails if the two files differ. A deploy bundles only the function's own folder, the same way `send-tutor-notices/notices.ts` works.
- **The form gets the time since it opened, not a timestamp.** It sends `elapsedMs` instead of the time the form opened, so a wrong clock on the user's device can't make a real user look like a bot.
- **IP hash salt.** The function uses `IP_HASH_SALT` if it is set; otherwise it uses a hash of the service-role key. That key is already available to the function, is secret and doesn't change, so the form works before the coordinator sets the optional salt.
- **The page wording admits that signed-in messages are linked to the account.** The task asks to store `user_id` when the user is signed in, so calling the form fully anonymous would be wrong for those users.
- **Each test run sends real email.** The function test sends 5 real `[בדיקה]` messages and the e2e test one more. Deleting the test rows afterwards also resets the rate limit, but the two test runs must not overlap.

---

# PLAN-contact-form.md — anonymous contact form

## 1. Goal / non-goals
**Goal:** The old support inbox no longer works. Replace it with `/contact`, a form that works without signing in. The `contact` Edge Function saves each message and emails it to the `CONTACT_TO` secret. The target address never appears in the repo, the bundle, the UI or the logs.
**Non-goals:** no admin inbox screen, no replies inside the app, no retries, no CAPTCHA, no new npm dependency, no new screenshots.

## 2. Acceptance criteria
1. `/contact` works signed in and signed out, on web and native, right-to-left, with the title 'צור/י קשר'. Add `<Stack.Screen name="contact" />` to `src/app/_layout.tsx`.
2. Fields:
   - **Message:** required, 10-2000 chars after trim, with a live `N/2000` counter that uses the same `messageLength` as validation.
   - **Reply email:** labelled 'מייל לתשובה (לא חובה)'.
   - **Category:** `Chip`s שאלה / בעיה טכנית / מורה / אחר, default שאלה.
   - **Honeypot:** a `TextInput` inside a 1×1 `View` with opacity 0 and `pointerEvents="none"`. It is hidden from screen readers (`aria-hidden`, `importantForAccessibility="no-hide-descendants"`, `accessibilityElementsHidden`) and has `tabIndex={-1}`.
3. The intro text says no sign-up or personal details are needed and that the reply email is optional. It also says that if the user is signed in, the message is linked to their account.
4. The form sends `{category, message, replyEmail, website, elapsedMs}`, where `elapsedMs = Date.now() - openedAt` and `openedAt` is set in an effect.
   - **Success:** `SuccessBurst` plus 'הפנייה נשלחה, תודה!'.
   - **Errors:** Hebrew text from `contactErrorText(code)` for invalid input, too fast, rate limit (429), network and server errors.
5. `ContactLine` shows 'אפשר לפנות אלינו דרך' followed by a link to `/contact` labelled 'צור/י קשר'. `CONTACT_EMAIL` and the mailto link are removed; `git grep -n "CONTACT_EMAIL\|mailto" src/` finds nothing.
6. `LegalLinks` (login, both places in profile, NavMenu) gets a third link: 'צור/י קשר' → `/contact`.
7. Migration 0027 creates `public.contact_messages` with RLS on and no policies. It revokes everything from `anon` and `authenticated`; only `service_role` has grants. Running `npm run db:apply` a second time applies nothing.
8. The function always answers with JSON `{error: code}`:

   | Request | Response |
   |---|---|
   | Wrong method | 405 |
   | Not JSON | 415 |
   | Body over 8 KB (checked against both `content-length` and the actual text) | 413 |
   | `Origin` not allowed | 403 |
   | Invalid fields | 400 `{error: code}` |
   | `elapsedMs < 3000` | 400 `too_fast`, nothing saved |
   | Honeypot filled | 200 `{ok:true}`, nothing saved, no mail |
   | 6th message in an hour from the same `ip_hash` | 429 |

9. A valid message saves one row and sends one plain-text mail. The row gets `user_id` when the bearer token is a valid user token.
   - `sent_at` is set when the mail is sent.
   - If the mail fails, or `SMTP_*` / `CONTACT_TO` are missing, the function still returns 200 and leaves `sent_at` null.
   - Logs are fixed strings only, such as `contact: send failed` or `contact: insert failed <pg code>`. They never include the body, the IP, the hash or any email address.
10. README, `store/listing.md`, `PLAN.md`, `AGENTS.md` and `/privacy` are updated as listed in section 3. `dist/`, `/tmp/x-ios` and `/tmp/x-android` contain no `@gmail`.

## 3. Files
- **`src/lib/contact.ts`** (new, no imports):
  - `CONTACT_CATEGORIES` (as const), `MESSAGE_MIN=10`, `MESSAGE_MAX=2000`, `MIN_FILL_MS=3000`, `messageLength`.
  - `validateContact(input: unknown)` returns `{ok, value}` or `{ok:false, error:'message_short'|'message_long'|'category'|'email'}`.
    - It trims input and accepts an empty reply email.
    - It rejects an email over 254 chars, any `[\r\n\x00-\x1f]` character, and a missing or second `@`. This blocks header injection.
  - `contactSubject(cat)` → `פנייה חדשה במפגש: <cat>`.
  - `contactBody({category, message, replyEmail, signedIn})` builds the plain-text body.
  - `contactErrorText(code)` gives the Hebrew error text.
- **`supabase/functions/contact/contact.ts`**: an exact copy of `src/lib/contact.ts`. A deploy bundles only the function's own folder, so this keeps the function self-contained like `send-tutor-notices/notices.ts`. A unit test fails if the two files differ.
- **`supabase/functions/contact/index.ts`** (new, deployed with `--no-verify-jwt`; tsc and eslint already skip `**/index.ts`):
  - **Mail:** `createClient` and the nodemailer setup are copied from `send-tutor-notices/index.ts`: smtp.gmail.com:465, `from: 'מפגש <SMTP_USER>'`, `to: CONTACT_TO`, plain `text` only. `replyTo` is set only when the validated email is non-empty.
  - **CORS:**
    - Allowed origins are `https://comen-il.pages.dev`, `https://mifgash-il.pages.dev` and `http://localhost:<any port>`.
    - Requests with no Origin (the native app) are allowed.
    - OPTIONS → 204.
    - Allowed headers: `authorization, apikey, content-type, x-client-info`.
  - **IP hash:**
    - The IP is the first entry of `x-forwarded-for`, else `unknown`.
    - `ip_hash = sha256hex(salt + ip)`.
    - The salt is the `IP_HASH_SALT` secret if set, else `sha256hex('contact-ip:' + SUPABASE_SERVICE_ROLE_KEY)`. Changing the key only resets the rate-limit counters.
  - **Rate limit:** count rows with this `ip_hash` from the last hour; at 5 or more, return 429.
  - **`user_id`:** if the bearer token is not the anon key, call `db.auth.getUser(token)`; any error means null.
- **`supabase/migrations/0027_contact_messages.sql`**:
  - **Columns:**
    - `id uuid pk default gen_random_uuid()`
    - `created_at timestamptz not null default now()`
    - `category text not null`, checked against the 4 values
    - `message text not null check (char_length between 10 and 2000)`
    - `reply_email text`, checked for at most 254 chars and no CR/LF
    - `user_id uuid references auth.users on delete set null`
    - `ip_hash text not null`
    - `sent_at timestamptz`
  - **Index:** `(ip_hash, created_at)`.
  - **Access:** RLS on, `revoke all … from anon, authenticated`, `grant select, insert, update, delete … to service_role`.
  - **Skipped:** no admin-read policy (the dashboard and service role are enough) and no cleanup job; rows are kept.
- **`src/lib/api.ts`**: `sendContactMessage(input)` calls `supabase.functions.invoke('contact', {body})`. A `FunctionsHttpError` maps to its `{error}` code, and a failed fetch maps to `network`.
- **`src/app/contact.tsx`** (new): built from `ScreenShell`, `Field` (multiline), `Chip`, `Button busy` and `SuccessBurst`, styled only with tokens from `theme.ts`.
- **App changes:**
  - `src/components/LegalPage.tsx`: `ContactLine` and `LegalLinks`.
  - `src/lib/config.ts`: delete `CONTACT_EMAIL` and its comment.
  - `src/app/_layout.tsx`: register the new screen.
  - `src/app/privacy.tsx`: add a paragraph saying the form stores the message, the optional reply email and a hashed IP, to answer requests and prevent abuse.
  - `privacy.tsx` and `terms.tsx`: new `contactLead` text.
- **Docs:**
  - `README.md` line 14: point to the contact form.
  - `README.md`: new section for the contact function: the deploy command and the secrets `CONTACT_TO`, `SMTP_USER`, `SMTP_PASS` and optional `IP_HASH_SALT`.
  - `README.md` line 174: the sender is the Gmail SMTP account set in the secrets; the old support inbox is disabled and not read.
  - `store/listing.md:97` → "In-app contact form (`https://comen-il.pages.dev/contact`)".
  - `PLAN.md` lines 34 and 49: add "(sender only; inbox disabled)".
  - `AGENTS.md`: a database bullet for `contact_messages` and the function, `contact` in the routes list, and `npm run test:contact` in the commands.
- **`package.json`**: add `"test:contact": "node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test 'tests/functions/*.test.mjs'"`.

## 4. Tests
- **`tests/unit/contact.test.ts`:**
  - Length limits 9/10/2000/2001 after trim.
  - Only the 4 categories are accepted.
  - Email: empty and `a@b.co` pass; CRLF, `\n`, a second `@`, spaces and 255 chars fail.
  - Subject and body text are correct, with no HTML in the body.
  - Every error code has Hebrew text.
  - The two `contact.ts` files are identical (`readFileSync`).
- **`tests/rls/rls.test.mjs`**, new `describe('contact messages')`:
  - Via `managementQuery`: RLS is on, there are no policies, and `anon`/`authenticated` have no table or column grants.
  - Select, insert, update and delete each fail or return nothing for `anon` and for a `makeUser('student')` client.
- **`tests/functions/contact.test.mjs`** (new; calls the deployed function with `fetch`):
  - Gets 405, 415, 413, 403 for a bad Origin, `message_short` and `email`.
  - Too fast → 400 and no row.
  - Honeypot → 200 and no row.
  - Five valid `[בדיקה] …` messages → 200; a sixth → 429.
  - Row counts are checked with `adminClient()`.
  - `after()` deletes rows `like '[בדיקה]%'` created since the test started, which also resets the rate limit.
- **`tests/e2e/contact.spec.mjs`** (new; creates no users):
  - Opens `contact`, picks 'בעיה טכנית' and types `[בדיקה] e2e …`.
  - Waits until 3 seconds have passed, submits, and expects 'הפנייה נשלחה, תודה!'.
  - `afterAll` deletes the rows with the service role.
- **`tests/e2e/legal.spec.mjs`:** also checks that the login page's 'צור/י קשר' link points to `/mifgash/contact` and that `/privacy` links to `/contact`.

## 5. Verification
- Everything in the AGENTS.md Definition of done: tsc, lint, `npm test`, `test:rls`, the web/iOS/Android exports, expo-doctor, prebuild, `check-secrets` and its self-test.
- `npm run db:apply` twice; the second run applies nothing.
- After the coordinator deploys `contact` and sets its secrets: `npm run test:contact`, then `npx playwright test tests/e2e/contact.spec.mjs` (or the full `npm run test:e2e`).
- `grep -rl "@gmail" dist /tmp/x-ios /tmp/x-android` prints nothing.

## 6. Risks / open questions
- **Real mail and a shared limit:** `test:contact` sends 5 real `[בדיקה]` emails and each e2e run sends 1. Both run from the same IP and share one limit, so run them one after the other; their cleanup resets the limit.
- **Order of steps:** migration 0027, the function and its secrets (`CONTACT_TO`, `SMTP_*`, optional `IP_HASH_SALT`) must be live before `test:contact` and the e2e test. The coordinator deploys with `supabase functions deploy contact --no-verify-jwt --project-ref splafkvueovbfavyllfd`.
- **Rate-limit race:** counting rows and then inserting is not atomic, so parallel bursts can slightly exceed 5 an hour. That is acceptable for an abuse limit.