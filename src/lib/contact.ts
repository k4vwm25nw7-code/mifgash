// Contact form rules shared by the app and the `contact` Edge Function.
// supabase/functions/contact/contact.ts is an exact copy (a deploy bundles only
// the function's folder); a unit test fails when the two differ. Keep it
// import-free so `node --test` and Deno can load it.

export const CONTACT_CATEGORIES = ['שאלה', 'בעיה טכנית', 'בעל מקצוע', 'אחר'] as const;
export type ContactCategory = (typeof CONTACT_CATEGORIES)[number];

export const MESSAGE_MIN = 10;
export const MESSAGE_MAX = 2000;
// Faster than this from opening the form to sending is treated as a bot.
export const MIN_FILL_MS = 3000;
const EMAIL_MAX = 254;

const RLM = '\u200F';

// Rate-limit key: only the client IP set by the platform's edge proxy
// (cf-connecting-ip, which Cloudflare overwrites on every request). Callers
// control x-forwarded-for and x-real-ip, so those are never read; requests
// without a trusted IP fall back to rateLimitKey's rules.
export function rateLimitIp(headers: { get(name: string): string | null }): string {
  return headers.get('cf-connecting-ip')?.trim() || 'unknown';
}

// The trusted IP. Without one, a verified user id gets its own bucket.
// A signed-out caller with no trusted IP has no bucket (null): those requests
// are refused, so they never share one counter. userId must come from a verified token.
export function rateLimitKey(
  headers: { get(name: string): string | null },
  userId: string | null,
): string | null {
  const ip = rateLimitIp(headers);
  if (ip !== 'unknown') return ip;
  if (userId) return `user:${userId}`;
  return null;
}

export type ContactValidationError = 'message_short' | 'message_long' | 'category' | 'email';
export type ContactErrorCode =
  | ContactValidationError
  | 'too_fast'
  | 'rate_limited'
  | 'too_large'
  | 'bad_request'
  | 'forbidden'
  | 'network'
  | 'server';

export type ContactValue = { category: ContactCategory; message: string; replyEmail: string };

// Characters after trimming, counted like Postgres char_length (code points).
export function messageLength(message: string): number {
  return Array.from(message.trim()).length;
}

function validEmail(email: string): boolean {
  if (email.length > EMAIL_MAX) return false;
  // Control characters (CR/LF above all) would allow header injection.
  for (let i = 0; i < email.length; i++) {
    const code = email.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validateContact(
  input: unknown,
): { ok: true; value: ContactValue } | { ok: false; error: ContactValidationError } {
  const raw = (input ?? {}) as Record<string, unknown>;
  const category = raw.category;
  if (typeof category !== 'string' || !(CONTACT_CATEGORIES as readonly string[]).includes(category)) {
    return { ok: false, error: 'category' };
  }
  const message = typeof raw.message === 'string' ? raw.message.trim() : '';
  const length = messageLength(message);
  if (length < MESSAGE_MIN) return { ok: false, error: 'message_short' };
  if (length > MESSAGE_MAX) return { ok: false, error: 'message_long' };
  if (raw.replyEmail !== undefined && typeof raw.replyEmail !== 'string') return { ok: false, error: 'email' };
  const replyEmail = typeof raw.replyEmail === 'string' ? raw.replyEmail.trim() : '';
  if (replyEmail && !validEmail(replyEmail)) return { ok: false, error: 'email' };
  return { ok: true, value: { category: category as ContactCategory, message, replyEmail } };
}

export function contactSubject(category: ContactCategory): string {
  return `פנייה חדשה ב־Comen: ${category}`;
}

function rlmPlainText(text: string): string {
  return text.split('\n').map((line) => RLM + line).join('\n');
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapRtlEmailHtml(inner: string): string {
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"></head>
<body dir="rtl" style="margin:0;padding:0">
<table role="presentation" width="100%" dir="rtl" style="direction:rtl;text-align:right;border-collapse:collapse">
<tr><td dir="rtl" style="direction:rtl;text-align:right;padding:16px;font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#111">
${inner}
</td></tr>
</table>
</body>
</html>`;
}

// Plain text only: the message is never interpreted as HTML.
export function contactBody({ category, message, replyEmail, signedIn }: ContactValue & { signedIn: boolean }): string {
  const plain = [
    `קטגוריה: ${category}`,
    `מייל לתשובה: ${replyEmail || 'לא נמסר'}`,
    `נשלח מחשבון מחובר: ${signedIn ? 'כן' : 'לא'}`,
    '',
    message,
  ].join('\n');
  return rlmPlainText(plain);
}

export function contactBodyHtml({
  category,
  message,
  replyEmail,
  signedIn,
}: ContactValue & { signedIn: boolean }): string {
  const replyLabel = replyEmail
    ? `מייל לתשובה: <bdi dir="ltr">${escapeHtml(replyEmail)}</bdi>`
    : `מייל לתשובה: לא נמסר`;
  const messageHtml = escapeHtml(message).replace(/\n/g, '<br>');
  const inner = [
    `<p dir="rtl" style="direction:rtl;text-align:right">קטגוריה: ${escapeHtml(category)}</p>`,
    `<p dir="rtl" style="direction:rtl;text-align:right">${replyLabel}</p>`,
    `<p dir="rtl" style="direction:rtl;text-align:right">נשלח מחשבון מחובר: ${signedIn ? 'כן' : 'לא'}</p>`,
    `<p dir="rtl" style="direction:rtl;text-align:right">${messageHtml}</p>`,
  ].join('\n');
  return wrapRtlEmailHtml(inner);
}

const ERROR_TEXT: Record<ContactErrorCode, string> = {
  message_short: `ההודעה קצרה מדי (לפחות ${MESSAGE_MIN} תווים).`,
  message_long: `ההודעה ארוכה מדי (עד ${MESSAGE_MAX} תווים).`,
  category: 'יש לבחור נושא לפנייה.',
  email: 'כתובת המייל לא תקינה. אפשר גם להשאיר את השדה ריק.',
  too_fast: 'השליחה הייתה מהירה מדי. יש לחכות רגע ולנסות שוב.',
  rate_limited: 'נשלחו יותר מדי פניות בשעה האחרונה. אפשר לנסות שוב מאוחר יותר.',
  too_large: 'ההודעה ארוכה מדי.',
  bad_request: 'לא הצלחנו לקרוא את הפנייה. אפשר לנסות שוב.',
  forbidden: 'הפנייה נחסמה. אפשר לנסות שוב מהאפליקציה.',
  network: 'אין חיבור לרשת. כדאי לבדוק את החיבור ולנסות שוב.',
  server: 'משהו השתבש בשליחה. אפשר לנסות שוב בעוד רגע.',
};

export function contactErrorText(code: string): string {
  return Object.hasOwn(ERROR_TEXT, code) ? ERROR_TEXT[code as ContactErrorCode] : ERROR_TEXT.server;
}

export type ContactSubmitResult = 'delivered' | 'queued';

export function contactSubmitNoticeText(result: ContactSubmitResult): string {
  if (result === 'queued') return 'הפנייה נשמרה ותישלח אלינו בהקדם.';
  return 'הפנייה נשלחה, תודה!';
}