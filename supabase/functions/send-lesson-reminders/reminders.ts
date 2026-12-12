// Pure rules for lesson reminder pushes. Import-free so `node --test` and the
// Deno Edge Function both load it.

export type ReminderKind = 'day' | 'soon';

export type ReminderBooking = {
  id: string;
  student_id: string;
  tutor_id: string;
  starts_at: string;
  student_name: string;
  tutor_name: string;
};

export type SentReminder = { booking_id: string; kind: string };

export type DueReminder = { booking: ReminderBooking; kind: ReminderKind };

export type PushMessage = {
  to: string;
  title: string;
  body: string;
  sound: 'default';
  data: { booking_id: string; kind: ReminderKind };
};

const HOUR = 3600 * 1000;

// Hours before the lesson start, [from, to).
export const REMINDER_WINDOWS: Record<ReminderKind, readonly [number, number]> = {
  day: [23, 25],
  soon: [0, 2],
};

// Widest lookahead the sender needs to query.
export const MAX_LOOKAHEAD_HOURS = 25;

export const EXPO_PUSH_CHUNK = 100;

export function reminderKind(startsAt: string, now: Date): ReminderKind | null {
  const hours = (new Date(startsAt).getTime() - now.getTime()) / HOUR;
  for (const kind of Object.keys(REMINDER_WINDOWS) as ReminderKind[]) {
    const [from, to] = REMINDER_WINDOWS[kind];
    if (hours >= from && hours < to) return kind;
  }
  return null;
}

// Confirmed bookings in a reminder window whose reminder of that kind was not sent.
export function selectDue(bookings: ReminderBooking[], sent: SentReminder[], now: Date): DueReminder[] {
  const done = new Set(sent.map((s) => `${s.booking_id}:${s.kind}`));
  const due: DueReminder[] = [];
  for (const booking of bookings) {
    const kind = reminderKind(booking.starts_at, now);
    if (kind && !done.has(`${booking.id}:${kind}`)) due.push({ booking, kind });
  }
  return due;
}

export function israelTime(instant: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jerusalem',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(instant));
}

export function reminderText(kind: ReminderKind, startsAt: string, withName: string): { title: string; body: string } {
  const time = israelTime(startsAt);
  if (kind === 'day') {
    return { title: 'תזכורת: שיעור מחר', body: `שיעור עם ${withName} מחר בשעה ${time}` };
  }
  return { title: 'השיעור מתחיל בקרוב', body: `שיעור עם ${withName} היום בשעה ${time}` };
}

// One message per device token of the student and of the tutor.
export function buildMessages(due: DueReminder[], tokensByUser: Map<string, string[]>): PushMessage[] {
  const messages: PushMessage[] = [];
  for (const { booking, kind } of due) {
    const recipients: [string, string][] = [
      [booking.student_id, booking.tutor_name],
      [booking.tutor_id, booking.student_name || 'תלמיד/ה'],
    ];
    for (const [userId, withName] of recipients) {
      const text = reminderText(kind, booking.starts_at, withName);
      for (const to of tokensByUser.get(userId) ?? []) {
        messages.push({ to, ...text, sound: 'default', data: { booking_id: booking.id, kind } });
      }
    }
  }
  return messages;
}

export function chunk<T>(items: T[], size = EXPO_PUSH_CHUNK): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}
