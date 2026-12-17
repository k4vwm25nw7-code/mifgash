// Pure rules for lesson reminder pushes. Import-free so `node --test` and the
// Deno Edge Function both load it.

// Off unless the secret is exactly "true". The legacy PUSH_SENDER_ENABLED
// secret is not read here.
export function pushSendingEnabled(flag: string | undefined): boolean {
  return flag === 'true';
}

export type ReminderKind = 'day' | 'soon';

export type ReminderBooking = {
  id: string;
  tutor_id: string;
  starts_at: string;
  student_profile_id: string;
  family_id: string;
  student_name: string;
  tutor_name: string;
};

export type FamilyMember = {
  user_id: string;
  family_id: string;
  role: 'parent' | 'child';
  student_profile_id: string | null;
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

// forStudent names whose lesson it is (for a parent's reminder).
export function reminderText(
  kind: ReminderKind,
  startsAt: string,
  withName: string,
  forStudent?: string,
): { title: string; body: string } {
  const time = israelTime(startsAt);
  // An empty name drops its part: "שיעור מחר ..." rather than a placeholder mid-sentence.
  const lesson = ['שיעור', forStudent ? `של ${forStudent}` : '', withName ? `עם ${withName}` : '']
    .filter(Boolean)
    .join(' ');
  if (kind === 'day') {
    return { title: 'תזכורת: שיעור מחר', body: `${lesson} מחר בשעה ${time}` };
  }
  return { title: 'השיעור מתחיל בקרוב', body: `${lesson} היום בשעה ${time}` };
}

export type Recipient = { userId: string; withName: string; forStudent?: string };

// The tutor, every parent of the booking's family and the child logins of the
// booking's profile; never a sibling's login.
export function recipientsFor(booking: ReminderBooking, members: FamilyMember[]): Recipient[] {
  // '' for an unnamed student (stored placeholder): the text then omits the name.
  const trimmed = booking.student_name?.trim() ?? '';
  const studentName = trimmed === 'תלמיד/ה' || trimmed === 'ללא שם' ? '' : trimmed;
  const recipients: Recipient[] = [{ userId: booking.tutor_id, withName: studentName }];
  for (const m of members) {
    if (m.family_id !== booking.family_id) continue;
    if (m.role === 'parent') {
      recipients.push({ userId: m.user_id, withName: booking.tutor_name, forStudent: studentName });
    } else if (m.student_profile_id === booking.student_profile_id) {
      recipients.push({ userId: m.user_id, withName: booking.tutor_name });
    }
  }
  return recipients;
}

// One message per device token of every recipient.
export function buildMessages(
  due: DueReminder[],
  members: FamilyMember[],
  tokensByUser: Map<string, string[]>,
): PushMessage[] {
  const messages: PushMessage[] = [];
  for (const { booking, kind } of due) {
    for (const { userId, withName, forStudent } of recipientsFor(booking, members)) {
      const text = reminderText(kind, booking.starts_at, withName, forStudent);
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
