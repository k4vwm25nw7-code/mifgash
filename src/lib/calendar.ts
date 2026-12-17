// "Add to calendar": a Google Calendar template link for one lesson. Pure and
// import-free so `node --test` can load it.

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

export function googleCalendarUrl(event: CalendarEvent): string {
  const params: [string, string][] = [
    ['action', 'TEMPLATE'],
    ['text', event.title],
    ['dates', `${calendarUtc(event.start)}/${calendarUtc(event.end)}`],
    ['details', event.description],
    ['location', event.location],
  ];
  return `https://calendar.google.com/calendar/render?${params
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')}`;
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
