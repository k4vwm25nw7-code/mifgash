// WhatsApp drafts the pro sends by hand. Nothing here contacts WhatsApp;
// the app only builds the Hebrew text and a wa.me / whatsapp:// link.
import { addDays, ANONYMOUS_STUDENT_NAME, jerusalemDay, zonedToUtc } from './domain.ts';
import { formatDayLabel, formatTime, formatTimeRange } from './format.ts';

export type WhatsAppDraftKind = 'reminder' | 'reschedule' | 'cancel';

export type WhatsAppDraftInput = {
  kind: WhatsAppDraftKind;
  studentName: string;
  start: string;
  end: string;
  // Where the lesson was, when it just moved.
  previousStart?: string;
  previousEnd?: string;
};

const STORED_PHONE = /^\+9725\d{8}$/;

// The number the draft opens. A parent number wins when both are saved:
// the text is the note to the household. An empty or invalid value is no phone.
export function contactPhone(
  contact: { phone?: string | null; parent_phone?: string | null } | null | undefined,
): string | null {
  const parent = contact?.parent_phone?.trim() ?? '';
  const own = contact?.phone?.trim() ?? '';
  if (STORED_PHONE.test(parent)) return parent;
  if (STORED_PHONE.test(own)) return own;
  return null;
}

function nameInMessage(name: string): string {
  const trimmed = name.replace(/\s+/g, ' ').trim();
  if (!trimmed || trimmed === ANONYMOUS_STUDENT_NAME || trimmed === 'ללא שם') return '';
  return trimmed;
}

function whenPhrase(start: string, end: string): string {
  return `${formatDayLabel(jerusalemDay(new Date(start)))} בשעות ${formatTimeRange(start, end)}`;
}

// One Hebrew message. Dates and times are Israel wall-clock, via formatDayLabel
// and formatTimeRange (the same range the calendar shows).
export function whatsAppDraftMessage(input: WhatsAppDraftInput): string {
  const who = nameInMessage(input.studentName);
  const hello = who ? `שלום ${who}, ` : 'שלום, ';
  const when = whenPhrase(input.start, input.end);
  if (input.kind === 'reminder') {
    return `${hello}תזכורת: מחר, ${when}. נתראה!`;
  }
  if (input.kind === 'cancel') {
    return `${hello}השיעור ב${when} מבוטל.`;
  }
  if (input.previousStart && input.previousEnd) {
    return `${hello}השיעור עבר מ${whenPhrase(input.previousStart, input.previousEnd)} ל${when}.`;
  }
  return `${hello}השיעור עבר ל${when}.`;
}

export function whatsAppDraftLabel(draft: WhatsAppDraftInput, phone: string | null): string {
  const who = nameInMessage(draft.studentName) || 'ללא שם';
  const action = phone ? 'וואטסאפ' : 'העתקת הודעה';
  const moment = draft.kind === 'reminder' ? 'תזכורת' : draft.kind === 'cancel' ? 'ביטול' : 'העברה';
  return `${action} ${moment} ל${who} ${formatTime(draft.start)}`;
}

// Web opens wa.me in a new tab. Native opens the WhatsApp app.
export function whatsAppDraftUrl(phone: string, text: string, platform: 'web' | 'native'): string {
  const digits = phone.replace(/^\+/, '');
  const encoded = encodeURIComponent(text);
  if (platform === 'native') return `whatsapp://send?phone=${digits}&text=${encoded}`;
  return `https://wa.me/${digits}?text=${encoded}`;
}

// True when the lesson's Israel calendar day is the day after `now`.
export function lessonIsTomorrow(startIso: string, now: Date): boolean {
  return jerusalemDay(new Date(startIso)) === addDays(jerusalemDay(now), 1);
}

export function reminderDraft(
  lesson: { studentName: string; start: string; end: string; cancelled: boolean },
  now: Date,
): WhatsAppDraftInput | null {
  if (lesson.cancelled || !lessonIsTomorrow(lesson.start, now)) return null;
  return { kind: 'reminder', studentName: lesson.studentName, start: lesson.start, end: lesson.end };
}

// Cancel and reschedule drafts for a lesson already on the calendar.
// A plain upcoming lesson has no draft here; tomorrow uses reminderDraft.
export function occurrenceActionDraft(
  lesson: {
    studentName: string;
    start: string;
    end: string;
    cancelled: boolean;
    moved: boolean;
    previousStart?: string | null;
    previousEnd?: string | null;
  },
  now: Date,
): WhatsAppDraftInput | null {
  const today = jerusalemDay(now);
  if (lesson.cancelled) {
    if (jerusalemDay(new Date(lesson.start)) < today) return null;
    return { kind: 'cancel', studentName: lesson.studentName, start: lesson.start, end: lesson.end };
  }
  if (!lesson.moved || Date.parse(lesson.end) <= now.getTime()) return null;
  const draft: WhatsAppDraftInput = {
    kind: 'reschedule',
    studentName: lesson.studentName,
    start: lesson.start,
    end: lesson.end,
  };
  if (lesson.previousStart && lesson.previousEnd) {
    draft.previousStart = lesson.previousStart;
    draft.previousEnd = lesson.previousEnd;
  }
  return draft;
}

// The weekly slot a moved lesson left, in Israel time.
export function weeklySlot(day: string, startMin: number, minutes: number): { start: string; end: string } {
  const start = zonedToUtc(day, startMin);
  return { start: start.toISOString(), end: new Date(start.getTime() + minutes * 60_000).toISOString() };
}
