// "Add to calendar": an iCalendar (RFC 5545) event and a Google Calendar
// template link for one lesson. Pure and import-free so `node --test` can load it.

export type CalendarEvent = {
  uid: string;
  start: Date;
  end: Date;
  title: string;
  description: string;
  location: string;
};

// 20261212T140000Z
export function icsUtc(instant: Date): string {
  return instant.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

// TEXT values escape backslash, semicolon, comma and newlines.
export function icsEscape(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

function utf8Length(char: string): number {
  const cp = char.codePointAt(0) ?? 0;
  return cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
}

// Lines longer than 75 octets continue on the next line after CRLF + space,
// never splitting a UTF-8 character (Hebrew is 2 octets per letter).
export function icsFold(line: string): string {
  const parts: string[] = [];
  let current = '';
  let octets = 0;
  for (const char of line) {
    const size = utf8Length(char);
    // Continuation lines start with a space, which counts toward their 75.
    if (octets + size > 75) {
      parts.push(current);
      current = ' ';
      octets = 1;
    }
    current += char;
    octets += size;
  }
  parts.push(current);
  return parts.join('\r\n');
}

export function buildIcs(event: CalendarEvent, stamp: Date): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mifgash//Lessons//HE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    `DTSTAMP:${icsUtc(stamp)}`,
    `DTSTART:${icsUtc(event.start)}`,
    `DTEND:${icsUtc(event.end)}`,
    `SUMMARY:${icsEscape(event.title)}`,
    `DESCRIPTION:${icsEscape(event.description)}`,
    `LOCATION:${icsEscape(event.location)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(icsFold).join('\r\n')}\r\n`;
}

// A link that downloads the event as a .ics file.
export function icsDataUrl(ics: string): string {
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}

// mifgash-lesson-2026-12-14-1600.ics, from the Israel-time start.
export function icsFileName(event: CalendarEvent): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jerusalem',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(event.start)
      .map((p) => [p.type, p.value]),
  );
  return `mifgash-lesson-${parts.year}-${parts.month}-${parts.day}-${parts.hour}${parts.minute}.ics`;
}

export function googleCalendarUrl(event: CalendarEvent): string {
  const params: [string, string][] = [
    ['action', 'TEMPLATE'],
    ['text', event.title],
    ['dates', `${icsUtc(event.start)}/${icsUtc(event.end)}`],
    ['details', event.description],
    ['location', event.location],
  ];
  return `https://calendar.google.com/calendar/render?${params
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')}`;
}

export type LessonEventInput = {
  id: string;
  starts_at: string;
  ends_at: string;
  note: string;
  lessonType: string | null;
  // Who downloads the event: the student sees the tutor's details; the tutor
  // cannot read the student's profile, so its event names no one.
  viewer: 'student' | 'tutor';
  tutor: {
    display_name: string;
    phone: string | null;
    email: string | null;
    whatsapp: string | null;
    online: boolean;
    in_person: boolean;
    regions: string[];
    // Absent in rows loaded before coverage existed (e.g. local fixtures).
    base_locality?: { name_he: string } | null;
  } | null;
  // The tutor's public page (student) or the dashboard (tutor).
  link: string;
};

function lessonLocation(tutor: LessonEventInput['tutor']): string {
  if (!tutor) return '';
  // The base locality when the tutor set one, otherwise the legacy regions.
  const place = tutor.base_locality
    ? `${tutor.base_locality.name_he} והסביבה`
    : tutor.regions.filter((r) => r !== 'אונליין').join(', ');
  const inPerson = place ? `פרונטלי (${place})` : 'פרונטלי';
  if (tutor.online && tutor.in_person) return `אונליין או ${inPerson}, בתיאום עם המורה`;
  if (tutor.in_person) return inPerson;
  return tutor.online ? 'אונליין' : '';
}

export function lessonEvent(input: LessonEventInput): CalendarEvent {
  const { tutor, viewer } = input;
  const what = input.lessonType ?? 'שיעור';
  // The tutor sees no student identity: the lesson type alone.
  const withWhom = viewer === 'student' ? (tutor?.display_name ?? 'המורה') : null;
  const lines = [withWhom ? `${what} עם ${withWhom}` : what];
  if (viewer === 'student' && tutor) {
    if (tutor.phone) lines.push(`טלפון: ${tutor.phone}`);
    if (tutor.email) lines.push(`מייל: ${tutor.email}`);
    if (tutor.whatsapp) lines.push(`וואטסאפ: https://wa.me/${tutor.whatsapp.replace(/^\+/, '')}`);
  }
  if (input.note.trim()) lines.push(`הערה: ${input.note.trim()}`);
  lines.push(input.link);
  return {
    uid: `${input.id}@mifgash`,
    start: new Date(input.starts_at),
    end: new Date(input.ends_at),
    title: withWhom ? `שיעור עם ${withWhom} · ${what}` : what,
    description: lines.join('\n'),
    location: lessonLocation(tutor),
  };
}
