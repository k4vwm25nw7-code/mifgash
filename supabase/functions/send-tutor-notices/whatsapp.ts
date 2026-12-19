// Channel choice and Hebrew WhatsApp template variables for user notices.
// Import-free so node --test and the Deno function both load it.
// The approved sender is the Messaging Service (env), never a hardcoded SID.

import { deliverable, lessonReminderDayWord, WEEKLY_SUMMARY_URL } from './notices.ts';

const TIME_ZONE = 'Asia/Jerusalem';

const dateFormat = new Intl.DateTimeFormat('he-IL', {
  timeZone: TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export const WHATSAPP_TEMPLATE_KEYS = [
  'tutor_booking_pending',
  'tutor_booking_confirmed',
  'tutor_cancel_student',
  'tutor_cancel_account_deleted',
  'tutor_cancel_admin',
  'tutor_approved',
  'tutor_rejected',
  'family_confirmed',
  'family_declined',
  'family_auto_declined',
  'family_tutor_cancelled',
  'family_tutor_rescheduled',
  'family_tutor_account_deleted',
  'lesson_reminder',
  'new_tutor_alert',
  'tutor_pending_nudge',
  'tutor_weekly_digest',
  'tutor_weekly_digest_v2',
  'admin_new_tutor',
  'admin_content_report',
] as const;

export type WhatsAppTemplateKey = (typeof WHATSAPP_TEMPLATE_KEYS)[number];

export type WhatsAppTemplateDef = {
  key: string;
  name: string;
  language: string;
  category: string;
  body: string;
  samples: Record<string, string>;
  content_sid?: string | null;
  // The approved template that public.whatsapp_templates still sends while Meta
  // reviews this one. A migration moves the row to `content_sid` once Meta
  // approves it, and the entry is then dropped.
  live?: { name: string; body: string; content_sid: string } | null;
};

const ANONYMOUS = new Set(['', 'תלמיד/ה', 'ללא שם']);

export type NoticeFacts = {
  studentName?: string;
  tutorName?: string;
  startsAt?: string;
  endsAt?: string;
  newStartsAt?: string;
  listed?: boolean;
  reason?: string | null;
  subjects?: string[];
  priceIls?: number;
  now?: Date;
  locationLine?: string;
  lessonCount?: number;
  pastLessonCount?: number;
  pastPaidIls?: number;
  upcomingLessonCount?: number;
  upcomingExpectedIls?: number;
  pastCancellations?: number;
  upcomingPending?: number;
  reportTarget?: string;
  reportReason?: string;
};

export function sanitizeTemplateValue(value: string): string {
  const clean = value.replace(/[\r\n\t]/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, 200);
  return clean || '-';
}

export function confirmedPhone(
  user: { phone?: string | null; phone_confirmed_at?: string | null } | null | undefined,
): string | null {
  if (!user?.phone || !user.phone_confirmed_at) return null;
  const phone = user.phone.trim();
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) return null;
  return phone;
}

export function chooseNoticeChannel(input: {
  flagOn: boolean;
  twilioReady: boolean;
  contentSid: string | null;
  phone: string | null;
  optedIn: boolean;
  email?: string | null;
}): 'whatsapp' | 'email' | 'in_app' {
  if (input.flagOn && input.twilioReady && input.contentSid && input.phone && input.optedIn) return 'whatsapp';
  if (deliverable(input.email)) return 'email';
  return 'in_app';
}

// Title and body stored for a person with no deliverable email. Caps match
// in_app_notices. Direction marks from the mail plain text are dropped.
export function inAppNoticeFields(subject: string, text: string): { title: string; body: string } {
  const clean = (value: string) => value.replace(/[\u200e\u200f\r]/g, '').replace(/[ \t]+\n/g, '\n').trim();
  const title = clean(subject).replace(/\s+/g, ' ').slice(0, 120);
  const body = clean(text).slice(0, 500);
  const safeTitle = title || 'עדכון';
  return { title: safeTitle, body: body || safeTitle };
}

export function isWhatsAppLimitError(status: number, body: string): boolean {
  if (status === 429) return true;
  if (body.includes('63018')) return true;
  try {
    const parsed = JSON.parse(body) as { code?: number | string; message?: string };
    if (String(parsed.code ?? '') === '63018') return true;
    if (typeof parsed.message === 'string' && /limit/i.test(parsed.message)) return true;
  } catch {
    // Plain-text error bodies are matched below.
  }
  return /limit/i.test(body);
}

export function whatsAppAddress(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.startsWith('whatsapp:')) return trimmed;
  const e164 = trimmed.startsWith('+') ? trimmed : `+${trimmed.replace(/\D/g, '')}`;
  return `whatsapp:${e164}`;
}

export function placeholderIndexes(body: string): string[] {
  const found = new Set<string>();
  for (const match of body.matchAll(/\{\{(\d+)\}\}/g)) found.add(match[1]);
  return [...found].sort((a, b) => Number(a) - Number(b));
}

function namedPerson(name: string | null | undefined): string {
  const trimmed = (name ?? '').replace(/[\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim();
  if (ANONYMOUS.has(trimmed)) return '';
  return trimmed;
}

function lessonWho(studentName: string | undefined, emptyWord: string): string {
  const name = namedPerson(studentName);
  return name ? `עם ${name}` : emptyWord;
}

function forWhom(studentName: string | undefined): string {
  const name = namedPerson(studentName);
  return name ? `עבור ${name}` : 'עבורך';
}

function tutorLabel(name: string | undefined): string {
  return namedPerson(name) || 'בעל המקצוע';
}

function israelDate(iso: string | undefined): string {
  if (!iso) return 'מועד לא ידוע';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'מועד לא ידוע';
  return dateFormat.format(date);
}

function israelTime(iso: string | undefined): string {
  if (!iso) return '00:00';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '00:00';
  return timeFormat.format(date);
}

function digestHeldPhrase(n: number): string {
  const count = Math.max(0, Math.trunc(n));
  if (count === 0) return 'אין שיעורים שהתקיימו';
  if (count === 1) return 'שיעור אחד שהתקיים';
  return `${count} שיעורים שהתקיימו`;
}

function digestScheduledPhrase(n: number): string {
  const count = Math.max(0, Math.trunc(n));
  if (count === 0) return 'אין שיעורים';
  if (count === 1) return 'שיעור אחד';
  return `${count} שיעורים`;
}

function digestExtraPhrase(cancellations: number, pending: number): string {
  const parts: string[] = [];
  const cancelled = Math.max(0, Math.trunc(cancellations));
  const waiting = Math.max(0, Math.trunc(pending));
  if (cancelled === 1) parts.push('ביטול אחד בשבוע שעבר.');
  else if (cancelled > 1) parts.push(`${cancelled} ביטולים בשבוע שעבר.`);
  if (waiting === 1) parts.push('בקשה אחת מחכה בשבוע הקרוב.');
  else if (waiting > 1) parts.push(`${waiting} בקשות מחכות בשבוע הקרוב.`);
  return parts.join(' ') || 'בהצלחה.';
}

// The approved weekly template stays in use until the v2 Content SID exists.
export function digestWhatsAppKey(v2Ready: boolean): 'tutor_weekly_digest_v2' | 'tutor_weekly_digest' {
  return v2Ready ? 'tutor_weekly_digest_v2' : 'tutor_weekly_digest';
}

function numbered(values: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  values.forEach((value, index) => {
    out[String(index + 1)] = sanitizeTemplateValue(value);
  });
  return out;
}

export function whatsappVariables(key: WhatsAppTemplateKey, facts: NoticeFacts): Record<string, string> {
  const when = facts.newStartsAt && key === 'family_tutor_rescheduled' ? facts.newStartsAt : facts.startsAt;
  const date = israelDate(when);
  const time = israelTime(when);
  switch (key) {
    case 'tutor_booking_pending':
    case 'tutor_booking_confirmed':
      return numbered([lessonWho(facts.studentName, 'חדש'), date, time]);
    case 'tutor_cancel_student':
      return numbered([lessonWho(facts.studentName, 'הזה'), date, time]);
    case 'tutor_cancel_account_deleted':
    case 'tutor_cancel_admin':
      return numbered([date, time]);
    case 'tutor_approved':
      return numbered([
        facts.listed
          ? 'הוא מופיע בחיפוש.'
          : 'הוא יופיע בחיפוש אחרי שיוגדרו שעות פעילות וסוג מפגש.',
      ]);
    case 'tutor_rejected': {
      const reason = namedPerson(facts.reason);
      return numbered([reason ? `סיבה: ${reason}` : 'לא צוינה סיבה.']);
    }
    case 'family_confirmed':
    case 'family_declined':
    case 'family_tutor_cancelled':
    case 'family_tutor_rescheduled':
    case 'family_tutor_account_deleted':
      return numbered([tutorLabel(facts.tutorName), forWhom(facts.studentName), date, time]);
    case 'family_auto_declined':
      return numbered([forWhom(facts.studentName), tutorLabel(facts.tutorName), date, time]);
    case 'lesson_reminder': {
      const now = facts.now ?? new Date();
      const day = facts.startsAt ? lessonReminderDayWord(facts.startsAt, now) : 'מחר';
      const range = `${israelTime(facts.startsAt)}–${israelTime(facts.endsAt ?? facts.startsAt)}`;
      const location = (facts.locationLine ?? '').replace(/[\r\n\t]/g, ' ').trim();
      return numbered([
        day,
        tutorLabel(facts.tutorName),
        forWhom(facts.studentName),
        israelDate(facts.startsAt),
        location ? `${range}, ${location}` : range,
      ]);
    }
    case 'new_tutor_alert': {
      const name = namedPerson(facts.tutorName);
      const subjects = (facts.subjects ?? []).map((s) => s.trim()).filter(Boolean).join(', ');
      const who = name && subjects ? `${name}, ${subjects}` : name || subjects || 'בעל מקצוע חדש';
      const price =
        typeof facts.priceIls === 'number' && facts.priceIls > 0
          ? `החל מ-${facts.priceIls} שקלים לשיעור.`
          : 'השיעור ללא תשלום.';
      return numbered([who, price]);
    }
    case 'tutor_pending_nudge':
      return numbered([lessonWho(facts.studentName, 'ללא שם'), date, time]);
    case 'tutor_weekly_digest':
      // First name only: no other personal data leaves in the message.
      // The approved template still names the coming week's lesson count.
      return numbered([
        namedPerson(facts.tutorName).split(' ')[0] || 'וברכה',
        String(Math.max(0, Math.trunc(facts.lessonCount ?? 0))),
        WEEKLY_SUMMARY_URL,
      ]);
    case 'tutor_weekly_digest_v2':
      // Used only after Meta approves this body. Until then the send path
      // keeps tutor_weekly_digest, whose Content SID is already approved.
      return numbered([
        namedPerson(facts.tutorName).split(' ')[0] || 'וברכה',
        digestHeldPhrase(facts.pastLessonCount ?? 0),
        String(Math.max(0, Math.trunc(facts.pastPaidIls ?? 0))),
        digestScheduledPhrase(facts.upcomingLessonCount ?? 0),
        String(Math.max(0, Math.trunc(facts.upcomingExpectedIls ?? 0))),
        digestExtraPhrase(facts.pastCancellations ?? 0, facts.upcomingPending ?? 0),
        WEEKLY_SUMMARY_URL,
      ]);
    case 'admin_new_tutor': {
      const name = namedPerson(facts.tutorName);
      const subjects = (facts.subjects ?? []).map((s) => s.trim()).filter(Boolean).join(', ');
      return numbered([name && subjects ? `${name}, ${subjects}` : name || subjects || 'ללא שם']);
    }
    case 'admin_content_report':
      return numbered([facts.reportTarget || 'תוכן', facts.reportReason || 'אחר']);
    default: {
      const never: never = key;
      throw new Error(`unknown whatsapp template ${never}`);
    }
  }
}

export function validateTemplateCatalog(templates: WhatsAppTemplateDef[]): string | null {
  if (templates.length !== WHATSAPP_TEMPLATE_KEYS.length) return 'template count';
  const keys = templates.map((t) => t.key);
  if (keys.join('\n') !== WHATSAPP_TEMPLATE_KEYS.join('\n')) return 'template keys';
  for (const template of templates) {
    if (template.category !== 'UTILITY') return `${template.key} category`;
    if (template.language !== 'he') return `${template.key} language`;
    if (!/^[a-z0-9_]+$/.test(template.name)) return `${template.key} name`;
    if (template.body.includes('/')) return `${template.key} slash`;
    // Meta rejects a variable at either end, even when only punctuation follows it.
    if (/^[\s.,:;!?]*\{\{/.test(template.body) || /\}\}[\s.,:;!?]*$/.test(template.body)) {
      return `${template.key} edge variable`;
    }
    const indexes = placeholderIndexes(template.body);
    // Meta also rejects bodies with too little fixed text for their variables
    // (4 fixed words for 3 variables and 6 for 4 were refused; 10 for 4 passed).
    const fixedWords = template.body.replace(/\{\{\d+\}\}/g, ' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
    if (fixedWords.length < 2 * indexes.length + 2) return `${template.key} too many variables`;
    const expected = indexes.map((_, i) => String(i + 1));
    if (indexes.join() !== expected.join()) return `${template.key} placeholders`;
    if (Object.keys(template.samples).sort().join() !== expected.join()) return `${template.key} samples`;
    if (template.live) {
      if (template.live.name === template.name) return `${template.key} live name`;
      if (!/^HX[0-9a-f]{32}$/.test(template.live.content_sid)) return `${template.key} live sid`;
      if (placeholderIndexes(template.live.body).join() !== indexes.join()) return `${template.key} live placeholders`;
    }
    for (const sample of Object.values(template.samples)) {
      if (!sample.trim() || /[\r\n]/.test(sample)) return `${template.key} sample`;
    }
  }
  return null;
}
