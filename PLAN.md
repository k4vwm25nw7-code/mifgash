# PLAN: WhatsApp OTP sign-in (email fallback)

## 1. Goal / non-goals
**Goal:** With `EXPO_PUBLIC_WHATSAPP_AUTH` on, sign-in/sign-up uses a 6-digit code via WhatsApp (Supabase phone OTP + Send SMS hook → `send-whatsapp-otp` → Meta template). Link **לקבל קוד במייל** keeps today’s email + magic-link flow. Flag **off** (default): UI and behavior unchanged vs `main`.
**Non-goals:** enable phone/hook on live, Meta setup, store builds, SQL migrations, profile “add phone” for existing email users (follow-up).

## 2. Acceptance criteria
1. `EXPO_PUBLIC_WHATSAPP_AUTH` unset/false: `LoginForm` + `/login` subtitles match current copy; `tests/e2e/login.spec.mjs` passes unchanged.
2. Flag true (local only): phone field first (LTR), normalize to E.164, `sendCode('phone')` → `signInWithOtp({ phone })`, verify → `verifyOtp({ phone, token, type: 'sms' })`; email path unchanged behind the link.
3. `normalizeIsraeliPhone` accepts bare `5xxxxxxxx` (+ existing `05` / `+972` / `972`); rejects others (`npm test`).
4. `supabase/functions/send-whatsapp-otp/`: Standard Webhooks verify (`SEND_SMS_HOOK_SECRET`, `v1,whsec_…`); Graph auth template (body + copy-code button); missing `WHATSAPP_*` → error JSON, no outbound call, logs only fixed strings (no phone/code).
5. Pure hook/send logic has `node --test` coverage with injected `fetch` (no live deploy test).

## 3. Files
- **Create:** `supabase/functions/send-whatsapp-otp/index.ts`, `whatsappOtp.ts` (parse hook payload, verify signature, build/send Graph request).
- **Change:** [`src/lib/otp.ts`](src/lib/otp.ts) (`Channel` `'email' | 'phone'`, phone branches), [`src/lib/domain.ts`](src/lib/domain.ts) (`5…` input), [`src/components/LoginForm.tsx`](src/components/LoginForm.tsx) (flag + dual mode), [`src/app/login.tsx`](src/app/login.tsx) (flag-aware subtitle), [`AGENTS.md`](AGENTS.md) (sign-in bullet). Tiny flag helper e.g. [`src/lib/whatsappAuth.ts`](src/lib/whatsappAuth.ts) (`EXPO_PUBLIC_WHATSAPP_AUTH === 'true'`).

## 4. Tests
- `tests/unit/whatsappOtp.test.ts` — signature, payload parse, Graph body, inert/missing secrets, mocked `fetch`.
- Extend `tests/unit/domain.test.ts` — `501234567` → `+972501234567`.
- Optional: `tests/unit/whatsappAuth.test.ts` — flag reads env.

## 5. Verification
```bash
npx tsc --noEmit && npx expo lint && npm test
npm run build:web
```

## 6. Switch-on (prod/staging, manual)
1. Meta: approved **authentication** template; `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`, optional `WHATSAPP_TEMPLATE_LANG` (default `he`).
2. Deploy `send-whatsapp-otp` (`--no-verify-jwt`); set function secrets + `SEND_SMS_HOOK_SECRET` (hook shared secret).
3. Supabase Auth: enable **Phone**; Send SMS hook URL → function; paste hook secret.
4. Web/EAS: `EXPO_PUBLIC_WHATSAPP_AUTH=true`; rebuild/export.

## 7. Risks
- Hook/Meta outage blocks phone login (email fallback mitigates).
- Separate auth identities if user signs in with phone vs email (Supabase linking; document for support).
- Israeli mobiles only; extending `normalizeIsraeliPhone` must not widen tutor DB checks.
- PII in logs if verification/send paths log payloads.

**Follow-up:** Profile UI to `updateUser({ phone })` + `verifyOtp` `phone_change` for email-only accounts.
## Amendment (orchestrator)
- Move the follow-up into scope: criterion 6. Flag on only: profile screen gets a small "אימות מספר וואטסאפ" section for signed-in users without a verified phone: phone input -> supabase.auth.updateUser({ phone }) -> code field -> verifyOtp({ phone, token, type: 'phone_change' }). Flag off: section not rendered. Put the two calls in src/lib/otp.ts (addPhone / verifyAddPhone).
- criterion 7: existing users who signed up by email keep logging in by email (the fallback link) unchanged.
- Function tests must run with plain `npm test` (node --test); keep Deno-specific code (Deno.serve, Deno.env) only in index.ts.

