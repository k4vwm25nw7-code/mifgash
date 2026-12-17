// "Add to calendar": one lesson as an .ics file. Pure and import-free so
// `node --test` can load it. The screen downloads it on the web and shares
// the file on iOS and Android.

export const CALENDAR_FILENAME = 'mifgash.ics';

export type CalendarEvent = {
  start: Date;
  end: Date;
  title: string;
  description: string;
  location: string;
};

// 20261212T140000Z
export function calendarUtc(instant: Date): string {
  return instant.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function icsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\n|\r/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

function utf8Size(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  if (code < 0x80) return 1;
  if (code < 0x800) return 2;
  if (code < 0x10000) return 3;
  return 4;
}

// RFC 5545: fold at 75 octets. A continuation line starts with one space.
function foldLine(line: string): string {
  let out = '';
  let buf = '';
  let octets = 0;
  for (const ch of line) {
    const size = utf8Size(ch);
    if (octets + size > 75) {
      out += `${buf}\r\n`;
      buf = ` ${ch}`;
      octets = 1 + size;
    } else {
      buf += ch;
      octets += size;
    }
  }
  return out + buf;
}

// A single VEVENT. `uid` is the booking id; `stamp` is when the file is built.
export function calendarIcs(event: CalendarEvent, opts: { uid: string; stamp: Date }): string {
  const uid = opts.uid.replace(/[\r\n]/g, '') || 'lesson';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mifgash//HE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}@mifgash`,
    `DTSTAMP:${calendarUtc(opts.stamp)}`,
    `DTSTART:${calendarUtc(event.start)}`,
    `DTEND:${calendarUtc(event.end)}`,
    `SUMMARY:${icsText(event.title)}`,
    `DESCRIPTION:${icsText(event.description)}`,
  ];
  if (event.location) lines.push(`LOCATION:${icsText(event.location)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

export type LessonEventInput = {
  starts_at: string;
  ends_at: string;
  note: string;
  lessonType: string | null;
  // Who adds the event: the student sees the tutor's details; the tutor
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
  if (tutor.online && tutor.in_person) return `אונליין או ${inPerson}, בתיאום עם בעל המקצוע`;
  if (tutor.in_person) return inPerson;
  return tutor.online ? 'אונליין' : '';
}

export function lessonEvent(input: LessonEventInput): CalendarEvent {
  const { tutor, viewer } = input;
  const what = input.lessonType ?? 'שיעור';
  // The tutor sees no student identity: the lesson type alone.
  const withWhom = viewer === 'student' ? (tutor?.display_name ?? 'בעל המקצוע') : null;
  const lines = [withWhom ? `${what} עם ${withWhom}` : what];
  if (viewer === 'student' && tutor) {
    if (tutor.phone) lines.push(`טלפון: ${tutor.phone}`);
    if (tutor.email) lines.push(`מייל: ${tutor.email}`);
    if (tutor.whatsapp) lines.push(`וואטסאפ: https://wa.me/${tutor.whatsapp.replace(/^\+/, '')}`);
  }
  if (input.note.trim()) lines.push(`הערה: ${input.note.trim()}`);
  lines.push(input.link);
  return {
    start: new Date(input.starts_at),
    end: new Date(input.ends_at),
    title: withWhom ? `שיעור עם ${withWhom} · ${what}` : what,
    description: lines.join('\n'),
    location: lessonLocation(tutor),
  };
}
