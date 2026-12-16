// Pure rules for the sign-in and contact-verification code flows (import-free
// so `node --test` can load it). `otp.ts` does the Supabase calls.

export const RESEND_SECONDS = 60;

// A signup checkbox is applied only for a login that was just created, and only
// to record an opt-out. A checked box matches the column default, so a later
// sign-in does not turn notifications back on.
export const SIGNUP_OPT_IN_WINDOW_MS = 10 * 60 * 1000;

export function shouldApplySignupWhatsappOptIn(createdAt: string, now: Date, checked: boolean): boolean {
  if (checked) return false;
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) return false;
  const delta = now.getTime() - created;
  return delta <= SIGNUP_OPT_IN_WINDOW_MS && delta >= -60_000;
}

// Supabase phone-provider channel for sign-in and for adding a phone.
// SMS, not WhatsApp: Meta blocks authentication templates on new accounts.
export const PHONE_OTP_CHANNEL = 'sms' as const;

export type OtpStep = 'send' | 'verify';

// Keeps only digits, at most six, as the user types or pastes a code.
export function cleanCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, 6);
}

export function isSixDigitCode(code: string): boolean {
  return /^\d{6}$/.test(code);
}

export function isEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input);
}

const RATE_LIMIT_CODES = new Set(['over_sms_send_rate_limit', 'over_email_send_rate_limit', 'over_request_rate_limit']);
const BAD_CODE_CODES = new Set(['otp_expired', 'invalid_credentials', 'flow_state_expired']);

// The Hebrew message for an auth error. Never auto-merges accounts: a phone or
// email already on another login is reported, not linked.
export function otpErrorMessage(error: unknown, step: OtpStep): string {
  const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
  if (status === 429 || (typeof code === 'string' && RATE_LIMIT_CODES.has(code))) {
    return 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.';
  }
  if (code === 'phone_exists') return 'המספר כבר שייך לחשבון אחר. אפשר להתחבר איתו ישירות.';
  if (code === 'email_exists') return 'המייל כבר שייך לחשבון אחר. אפשר להתחבר איתו ישירות.';
  if (code === 'validation_failed' && step === 'send') return 'המספר או המייל לא תקינים. בדקו ונסו שוב.';
  if (step === 'verify' && ((typeof code === 'string' && BAD_CODE_CODES.has(code)) || status === 403)) {
    return 'הקוד שגוי או שפג תוקפו. אפשר לבקש קוד חדש.';
  }
  return step === 'send' ? 'לא הצלחנו לשלוח את הקוד. נסו שוב בעוד דקה.' : 'לא הצלחנו לבדוק את הקוד. נסו שוב.';
}
