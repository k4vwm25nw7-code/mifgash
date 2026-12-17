// The pro's in-app weekly summary: the next 7 Israel days (today included),
// their lessons, waiting requests and open hours. The Sunday digest
// (send-tutor-notices/proAutomations.ts) counts lessons the same way:
// confirmed bookings plus the regular lessons of active students, cancelled
// ones left out; waiting requests are listed apart and not counted.
// weekTotals adds the money: the 7 days before today and the 7 days from
// today, counted like the dashboard month summary (tutorPeriodStats).
import {
  addDays,
  bookingStudentLabel,
  expandSeries,
  jerusalemDay,
  jerusalemParts,
  SLOT_STEP_MIN,
  tutorPeriodStats,
  weekdayOf,
  type AvailabilityRule,
  type BookingStatus,
  type LessonEntry,
  type LessonSeries,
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

// One line for the dashboard card.
export function weeklySummaryHint(summary: Pick<WeeklySummary, 'lessonCount' | 'requestCount' | 'openMinutes'>): string {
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
  return `7 הימים הקרובים: ${lessons}${requests}, ${open}`;
}

export type WeekTotals = {
  // Lessons held, income from their prices, and cancellations.
  past: { from: string; to: string; lessons: number; incomeIls: number; unpriced: number; cancellations: number };
  // Lessons on the calendar and their expected income.
  upcoming: { from: string; to: string; lessons: number; expectedIls: number; unpriced: number };
};

export type WeekTotalsInput = Omit<MonthStatsInput, 'occurrences'> & {
  now: Date;
  timeOff: SummaryInput['timeOff'];
  students: readonly Pick<TutorStudent, 'id' | 'active'>[];
  series: readonly LessonSeries[];
  entries: readonly LessonEntry[];
};

// Past: the 7 Israel days before today. Upcoming: today and the 6 days after,
// like weeklySummary. A regular lesson of a former student still counts once
// it has ended, as in the month summary.
export function weekTotals(input: WeekTotalsInput): WeekTotals {
  const today = jerusalemDay(input.now);
  const pastFrom = addDays(today, -WEEKLY_SUMMARY_DAYS);
  const pastTo = addDays(today, -1);
  const upTo = addDays(today, WEEKLY_SUMMARY_DAYS - 1);
  const active = new Set(input.students.filter((s) => s.active).map((s) => s.id));
  const typeOf = new Map(input.series.map((s) => [s.id, s.lesson_type_id]));
  const occurrences = expandSeries(input.series, input.entries, input.timeOff, pastFrom, upTo)
    .filter((o) => active.has(o.studentId) || Date.parse(o.end) <= input.now.getTime())
    .map((o) => ({
      seriesId: o.seriesId,
      studentId: o.studentId,
      studentName: '',
      day: o.day,
      start: o.start,
      end: o.end,
      cancelled: o.cancelled,
      lessonTypeId: typeOf.get(o.seriesId) ?? null,
    }));
  const stats = { ...input, occurrences };
  const past = tutorPeriodStats(stats, pastFrom, pastTo, input.now);
  const upcoming = tutorPeriodStats(stats, today, upTo, input.now);
  return {
    past: {
      from: pastFrom,
      to: pastTo,
      lessons: past.lessons,
      incomeIls: past.expectedIls,
      unpriced: past.unpriced,
      cancellations: past.cancellations,
    },
    upcoming: {
      from: today,
      to: upTo,
      lessons: upcoming.lessons,
      expectedIls: upcoming.expectedIls,
      unpriced: upcoming.unpriced,
    },
  };
}
