// The pro's in-app weekly summary: the next 7 Israel days (today included),
// their lessons, waiting requests and open hours, plus the previous 7 days
// (lessons that already ended, income marked paid, cancellations). The Sunday
// digest (send-tutor-notices/proAutomations.ts) counts the same lessons and
// the same shekels: confirmed bookings plus regular lessons, cancelled and
// no-shows left out of the money, rescheduled rows left out of both.
import {
  addDays,
  bookingStudentLabel,
  expandSeries,
  formatIls,
  jerusalemDay,
  jerusalemParts,
  SLOT_STEP_MIN,
  tutorSpanStats,
  weekdayOf,
  type AvailabilityRule,
  type BookingStatus,
  type LessonEntry,
  type LessonMark,
  type LessonSeries,
  type MonthStatsBooking,
  type MonthStatsInput,
  type TimeOff,
  type TutorStudent,
} from './domain.ts';

export const WEEKLY_SUMMARY_DAYS = 7;

type MinuteRange = { startMin: number; endMin: number };

export type SummaryLesson = {
  key: string;
  start: string;
  end: string;
  name: string;
  // A regular lesson of a student in "התלמידים שלי", not an app booking.
  regular: boolean;
};

export type SummaryDay = {
  day: string;
  off: boolean;
  // Has weekly hours on this weekday.
  works: boolean;
  lessons: SummaryLesson[];
  requests: SummaryLesson[];
  open: MinuteRange[];
};

export type WeeklySummary = {
  from: string;
  to: string;
  lessonCount: number;
  requestCount: number;
  openMinutes: number;
  days: SummaryDay[];
};

export type SummaryInput = {
  now: Date;
  rules: readonly Pick<AvailabilityRule, 'weekday' | 'start_min' | 'end_min'>[];
  timeOff: readonly Pick<TimeOff, 'first_day' | 'last_day'>[];
  bookings: readonly { id: string; starts_at: string; ends_at: string; status: BookingStatus; student_name: string }[];
  students: readonly Pick<TutorStudent, 'id' | 'name' | 'active'>[];
  series: readonly LessonSeries[];
  entries: readonly LessonEntry[];
};

// The local minutes of [start, end) on `day`, clipped to that day; null when none.
function minutesOn(start: string, end: string, day: string): MinuteRange | null {
  const s = jerusalemParts(new Date(start));
  const e = jerusalemParts(new Date(end));
  const startMin = s.day < day ? 0 : s.day === day ? s.hour * 60 + s.minute : null;
  const endMin = e.day > day ? 24 * 60 : e.day === day ? e.hour * 60 + e.minute : null;
  if (startMin === null || endMin === null || endMin <= startMin) return null;
  return { startMin, endMin };
}

function subtract(open: MinuteRange[], busy: readonly MinuteRange[]): MinuteRange[] {
  let parts = open;
  for (const b of busy) {
    parts = parts.flatMap((p) => {
      if (b.endMin <= p.startMin || b.startMin >= p.endMin) return [p];
      const out: MinuteRange[] = [];
      if (b.startMin > p.startMin) out.push({ startMin: p.startMin, endMin: b.startMin });
      if (b.endMin < p.endMin) out.push({ startMin: b.endMin, endMin: p.endMin });
      return out;
    });
  }
  return parts;
}

export function weeklySummary(input: SummaryInput): WeeklySummary {
  const nowParts = jerusalemParts(input.now);
  const from = nowParts.day;
  const to = addDays(from, WEEKLY_SUMMARY_DAYS - 1);
  // Hours that already passed today are not open; rounded up to the grid.
  const nowMin = Math.ceil((nowParts.hour * 60 + nowParts.minute) / SLOT_STEP_MIN) * SLOT_STEP_MIN;

  const names = new Map(input.students.filter((s) => s.active).map((s) => [s.id, s.name]));
  const series = input.series.filter((s) => names.has(s.tutor_student_id));
  const occurrences = expandSeries(series, input.entries, input.timeOff, from, to).filter((o) => !o.cancelled);

  const lessons: SummaryLesson[] = [];
  const requests: SummaryLesson[] = [];
  for (const b of input.bookings) {
    if (b.status !== 'confirmed' && b.status !== 'pending') continue;
    const day = jerusalemParts(new Date(b.starts_at)).day;
    if (day < from || day > to) continue;
    const item = { key: b.id, start: b.starts_at, end: b.ends_at, name: bookingStudentLabel(b.student_name), regular: false };
    (b.status === 'confirmed' ? lessons : requests).push(item);
  }
  for (const o of occurrences) {
    lessons.push({
      key: `${o.seriesId}|${o.day}`,
      start: o.start,
      end: o.end,
      name: bookingStudentLabel(names.get(o.studentId) ?? ''),
      regular: true,
    });
  }
  const byStart = (a: SummaryLesson, b: SummaryLesson) => Date.parse(a.start) - Date.parse(b.start);
  lessons.sort(byStart);
  requests.sort(byStart);

  const days: SummaryDay[] = [];
  let openMinutes = 0;
  for (let i = 0; i < WEEKLY_SUMMARY_DAYS; i++) {
    const day = addDays(from, i);
    const off = input.timeOff.some((t) => t.first_day <= day && day <= t.last_day);
    const hours = input.rules
      .filter((r) => r.weekday === weekdayOf(day))
      .map((r) => ({ startMin: r.start_min, endMin: r.end_min }))
      .sort((a, b) => a.startMin - b.startMin);
    const onDay = (l: SummaryLesson) => jerusalemParts(new Date(l.start)).day === day;
    const dayLessons = lessons.filter(onDay);
    const dayRequests = requests.filter(onDay);
    let open: MinuteRange[] = [];
    if (!off) {
      const busy = [...lessons, ...requests]
        .map((l) => minutesOn(l.start, l.end, day))
        .filter((r): r is MinuteRange => r !== null);
      if (i === 0) busy.push({ startMin: 0, endMin: nowMin });
      open = subtract(hours, busy);
    }
    openMinutes += open.reduce((sum, r) => sum + r.endMin - r.startMin, 0);
    days.push({ day, off, works: hours.length > 0, lessons: dayLessons, requests: dayRequests, open });
  }

  return { from, to, lessonCount: lessons.length, requestCount: requests.length, openMinutes, days };
}

export type WeekSlice = {
  from: string;
  to: string;
  lessons: number;
  cancellations: number;
  expectedIls: number;
  paidIls: number;
};

export type WeeklyMoney = {
  past: WeekSlice;
  upcoming: WeekSlice;
  pending: number;
};

export type WeeklyMoneyInput = {
  now: Date;
  timeOff: readonly Pick<TimeOff, 'first_day' | 'last_day'>[];
  bookings: readonly MonthStatsBooking[];
  students: readonly Pick<TutorStudent, 'id' | 'name' | 'active'>[];
  series: readonly LessonSeries[];
  entries: readonly LessonEntry[];
  bookingMarks: ReadonlyMap<string, LessonMark>;
  lessonMarks: ReadonlyMap<string, LessonMark>;
  prices: ReadonlyMap<string, number>;
};

// Previous 7 Israel days, then the next 7 starting on `anchor` (today, or the
// Sunday the digest was queued for). The two windows share no day.
export function weeklyWindows(anchor: string): { pastFrom: string; pastTo: string; upcomingFrom: string; upcomingTo: string } {
  return {
    pastFrom: addDays(anchor, -7),
    pastTo: addDays(anchor, -1),
    upcomingFrom: anchor,
    upcomingTo: addDays(anchor, WEEKLY_SUMMARY_DAYS - 1),
  };
}

function sliceOf(stats: { lessons: number; cancellations: number; expectedIls: number; paidIls: number }, from: string, to: string): WeekSlice {
  return {
    from,
    to,
    lessons: stats.lessons,
    cancellations: stats.cancellations,
    expectedIls: stats.expectedIls,
    paidIls: stats.paidIls,
  };
}

// Past income is the shekels marked paid (cash, Bit or PayBox), the same sum
// as the month line "סומן כשולם". Upcoming income is the price of scheduled
// lessons, whether or not they are marked paid. A missing lesson type stays
// out of both sums. Pending requests are counted apart and are not income.
export function weeklyMoney(input: WeeklyMoneyInput, anchor = jerusalemDay(input.now)): WeeklyMoney {
  const windows = weeklyWindows(anchor);
  const known = new Set(input.students.map((student) => student.id));
  const active = new Set(input.students.filter((student) => student.active).map((student) => student.id));
  const names = new Map(input.students.map((student) => [student.id, student.name]));
  const series = input.series.filter((item) => known.has(item.tutor_student_id));
  const seriesById = new Map(series.map((item) => [item.id, item]));
  const nowMs = input.now.getTime();
  const occurrences = expandSeries(series, input.entries, input.timeOff, windows.pastFrom, windows.upcomingTo)
    .filter((occurrence) => active.has(occurrence.studentId) || Date.parse(occurrence.end) <= nowMs)
    .map((occurrence) => ({
      seriesId: occurrence.seriesId,
      studentId: occurrence.studentId,
      studentName: names.get(occurrence.studentId) ?? '',
      day: occurrence.day,
      start: occurrence.start,
      end: occurrence.end,
      cancelled: occurrence.cancelled,
      lessonTypeId: seriesById.get(occurrence.seriesId)?.lesson_type_id ?? null,
    }));
  const statsInput: MonthStatsInput = {
    bookings: input.bookings,
    occurrences,
    bookingMarks: input.bookingMarks,
    lessonMarks: input.lessonMarks,
    prices: input.prices,
  };
  let pending = 0;
  for (const booking of input.bookings) {
    if (booking.status !== 'pending') continue;
    const day = jerusalemDay(new Date(booking.starts_at));
    if (day >= windows.upcomingFrom && day <= windows.upcomingTo) pending += 1;
  }
  return {
    past: sliceOf(tutorSpanStats(statsInput, windows.pastFrom, windows.pastTo, input.now, true), windows.pastFrom, windows.pastTo),
    upcoming: sliceOf(
      tutorSpanStats(statsInput, windows.upcomingFrom, windows.upcomingTo, input.now, false),
      windows.upcomingFrom,
      windows.upcomingTo,
    ),
    pending,
  };
}

export function heldLessonLine(n: number): string {
  if (n === 0) return 'אין שיעורים שהתקיימו';
  if (n === 1) return 'שיעור אחד שהתקיים';
  return `${n} שיעורים שהתקיימו`;
}

export function scheduledLessonLine(n: number): string {
  if (n === 0) return 'אין שיעורים';
  if (n === 1) return 'שיעור אחד';
  return `${n} שיעורים`;
}

function shekels(n: number): string {
  return `\u2066${formatIls(n)}\u2069`;
}

export function pastWeekLines(slice: Pick<WeekSlice, 'lessons' | 'paidIls' | 'cancellations'>): string[] {
  const lines = [heldLessonLine(slice.lessons), `הכנסה: ${shekels(slice.paidIls)}`];
  if (slice.cancellations === 1) lines.push('ביטול אחד');
  else if (slice.cancellations > 1) lines.push(`${slice.cancellations} ביטולים`);
  return lines;
}

export function upcomingWeekLines(slice: Pick<WeekSlice, 'lessons' | 'expectedIls'>, pending: number): string[] {
  const lines = [scheduledLessonLine(slice.lessons), `צפי הכנסה: ${shekels(slice.expectedIls)}`];
  if (pending === 1) lines.push('בקשה אחת מחכה');
  else if (pending > 1) lines.push(`${pending} בקשות מחכות`);
  return lines;
}

// One line for the dashboard card. `past` adds the previous week's lessons and
// the income already marked paid.
export function weeklySummaryHint(
  summary: Pick<WeeklySummary, 'lessonCount' | 'requestCount' | 'openMinutes'>,
  past?: Pick<WeekSlice, 'lessons' | 'paidIls'>,
): string {
  const lessons =
    summary.lessonCount === 0
      ? 'אין שיעורים'
      : summary.lessonCount === 1
        ? 'שיעור אחד'
        : `${summary.lessonCount} שיעורים`;
  const requests =
    summary.requestCount === 0
      ? ''
      : summary.requestCount === 1
        ? ', בקשה אחת מחכה'
        : `, ${summary.requestCount} בקשות מחכות`;
  const hours = Math.floor(summary.openMinutes / 60);
  const open =
    summary.openMinutes === 0
      ? 'אין שעות פנויות'
      : hours === 0
        ? 'פחות משעה פנויה'
        : hours === 1
          ? 'שעה פנויה'
          : `${hours} שעות פנויות`;
  const upcoming = `7 הימים הקרובים: ${lessons}${requests}, ${open}`;
  if (!past) return upcoming;
  return `${upcoming}. שבוע שעבר: ${scheduledLessonLine(past.lessons)}, הכנסה ${shekels(past.paidIls)}`;
}
