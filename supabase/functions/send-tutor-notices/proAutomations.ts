// Pending-request nudge and the opt-in weekly digest (past and upcoming week). Import-free so node --test
// and the Deno function both load it. Selection here mirrors the SQL in
// 0071_pro_automations.sql.

import { escapeHtml, pRtl, PUBLIC_APP_BASE, rlmPlainText, WEEKLY_SUMMARY_URL, wrapRtlEmailHtml } from './notices.ts';

const TIME_ZONE = 'Asia/Jerusalem';
const AUTO_DECLINE_MS = 48 * 3600 * 1000;
const NUDGE_LEAD_MS = 24 * 3600 * 1000;

const ANONYMOUS = new Set(['', 'תלמיד/ה', 'ללא שם']);

const dateFormat = new Intl.DateTimeFormat('he-IL', {
  timeZone: TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

export type PendingNudgeRow = {
  status: string;
  tutorId: string | null;
  isDemo: boolean;
  createdAt: string;
  startsAt: string;
};

export type MinuteRange = { startMin: number; endMin: number };

export type DigestRule = { weekday: number; startMin: number; endMin: number };
export type DigestTimeOff = { firstDay: string; lastDay: string };
export type DigestBooking = {
  startsAt: string;
  endsAt: string;
  status: string;
  studentName: string;
  lessonName: string;
};
export type DigestSeries = {
  id: string;
  studentName: string;
  weekday: number;
  startMin: number;
  minutes: number;
  firstDay: string;
  lastDay: string | null;
  active: boolean;
};
export type DigestEntry = {
  seriesId: string;
  occurrenceDay: string;
  cancelled: boolean;
  movedTo: string | null;
};

export type WeeklyDigestContent = {
  lessonLines: string[];
  lessonHtml: string[];
  requestLines: string[];
  requestHtml: string[];
  openLines: string[];
  openHtml: string[];
  lessonCount: number;
};

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function wallClock(instant: Date): number[] {
  const fields = Object.fromEntries(partsFormat.formatToParts(instant).map((part) => [part.type, part.value]));
  return [fields.year, fields.month, fields.day, fields.hour, fields.minute, fields.second].map(Number);
}

export function israelDay(instant: Date): string {
  const [year, month, date] = wallClock(instant);
  return `${year}-${pad(month)}-${pad(date)}`;
}

function weekdayOf(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date)).getUTCDay();
}

export function addDays(day: string, n: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, date + n));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

function offsetAt(instant: number): number {
  const [year, month, date, hour, minute, second] = wallClock(new Date(instant));
  return Math.round((Date.UTC(year, month - 1, date, hour, minute, second) - Math.floor(instant / 1000) * 1000) / 60_000);
}

export function zonedToUtc(day: string, minutes: number): Date {
  const [year, month, date] = day.split('-').map(Number);
  const asUtc = Date.UTC(year, month - 1, date, 0, minutes);
  const first = asUtc - offsetAt(asUtc) * 60_000;
  return new Date(asUtc - offsetAt(first) * 60_000);
}

function israelMinutes(iso: string): { day: string; minutes: number } {
  const [year, month, date, hour, minute] = wallClock(new Date(iso));
  return { day: `${year}-${pad(month)}-${pad(date)}`, minutes: hour * 60 + minute };
}

/** Sunday 08:00 Asia/Jerusalem through the end of that Sunday. Mirrors weekly_digest_due. */
export function weeklyDigestDue(now: Date): boolean {
  const day = israelDay(now);
  if (weekdayOf(day) !== 0) return false;
  const [, , , hour, minute] = wallClock(now);
  return hour * 60 + minute >= 8 * 60;
}

/** Opted-in pros only. Demo profiles are never mailed. */
export function weeklyDigestCandidate(optIn: boolean, isDemo: boolean): boolean {
  return optIn === true && isDemo === false;
}

/**
 * True in the 24 hours before auto-decline, and only when that moment is not
 * before the request was created. Mirrors pending_nudge_candidates.
 */
export function shouldEnqueuePendingNudge(row: PendingNudgeRow, now: Date): boolean {
  if (row.status !== 'pending' || !row.tutorId || row.isDemo) return false;
  const created = new Date(row.createdAt).getTime();
  const starts = new Date(row.startsAt).getTime();
  if (Number.isNaN(created) || Number.isNaN(starts)) return false;
  if (starts < created + NUDGE_LEAD_MS) return false;
  const deadline = Math.min(created + AUTO_DECLINE_MS, starts);
  const nudgeAt = deadline - NUDGE_LEAD_MS;
  const t = now.getTime();
  return t >= nudgeAt && t < deadline;
}

function named(name: string | null | undefined): string {
  const trimmed = (name ?? '').replace(/\s+/g, ' ').trim();
  if (ANONYMOUS.has(trimmed)) return '';
  return trimmed;
}

function formatMin(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function ltrRange(startMin: number, endMin: number): { plain: string; html: string } {
  const text = `${formatMin(startMin)}–${formatMin(endMin)}`;
  return { plain: `⁦${text}⁩`, html: `<bdi dir="ltr">${escapeHtml(text)}</bdi>` };
}

function dayLabel(day: string): string {
  return dateFormat.format(zonedToUtc(day, 12 * 60));
}

function mergeRanges(ranges: MinuteRange[]): MinuteRange[] {
  const sorted = ranges
    .filter((range) => range.endMin > range.startMin)
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  const out: MinuteRange[] = [];
  for (const range of sorted) {
    const last = out[out.length - 1];
    if (!last || range.startMin > last.endMin) out.push({ ...range });
    else last.endMin = Math.max(last.endMin, range.endMin);
  }
  return out;
}

function subtractRanges(open: MinuteRange[], busy: MinuteRange[]): MinuteRange[] {
  let parts = mergeRanges(open);
  for (const block of mergeRanges(busy)) {
    const next: MinuteRange[] = [];
    for (const part of parts) {
      if (block.endMin <= part.startMin || block.startMin >= part.endMin) {
        next.push(part);
        continue;
      }
      if (block.startMin > part.startMin) next.push({ startMin: part.startMin, endMin: block.startMin });
      if (block.endMin < part.endMin) next.push({ startMin: block.endMin, endMin: part.endMin });
    }
    parts = next;
  }
  return parts;
}

function onDay(startIso: string, endIso: string, day: string): MinuteRange | null {
  const start = israelMinutes(startIso);
  const end = israelMinutes(endIso);
  if (start.day === day && end.day === day && end.minutes > start.minutes) {
    return { startMin: start.minutes, endMin: end.minutes };
  }
  if (start.day === day && end.day === addDays(day, 1) && end.minutes === 0) {
    return { startMin: start.minutes, endMin: 24 * 60 };
  }
  return null;
}

function isOff(day: string, timeOff: readonly DigestTimeOff[]): boolean {
  return timeOff.some((span) => span.firstDay <= day && day <= span.lastDay);
}

export type DigestOccurrence = { startsAt: string; endsAt: string; label: string };

/** Active series lessons in [weekStart, weekStart + 7 days). Cancelled ones are omitted. */
export function digestSeriesLessons(
  series: readonly DigestSeries[],
  entries: readonly DigestEntry[],
  timeOff: readonly DigestTimeOff[],
  weekStart: string,
): DigestOccurrence[] {
  const weekEnd = addDays(weekStart, 6);
  const out: DigestOccurrence[] = [];
  for (const item of series) {
    if (!item.active) continue;
    const label = named(item.studentName) || 'ללא שם';
    const first = item.firstDay > weekStart ? item.firstDay : weekStart;
    const lastLimit = item.lastDay !== null && item.lastDay < weekEnd ? item.lastDay : weekEnd;
    for (let day = first; day <= lastLimit; day = addDays(day, 1)) {
      if (weekdayOf(day) !== item.weekday) continue;
      if (isOff(day, timeOff)) continue;
      const entry = entries.find((row) => row.seriesId === item.id && row.occurrenceDay === day);
      if (entry?.cancelled || entry?.movedTo) continue;
      const start = zonedToUtc(day, item.startMin);
      out.push({
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + item.minutes * 60_000).toISOString(),
        label,
      });
    }
    for (const entry of entries) {
      if (entry.seriesId !== item.id || !entry.movedTo || entry.cancelled) continue;
      if (entry.occurrenceDay < item.firstDay || (item.lastDay !== null && entry.occurrenceDay > item.lastDay)) continue;
      if (weekdayOf(entry.occurrenceDay) !== item.weekday) continue;
      const moved = new Date(entry.movedTo);
      const movedDay = israelDay(moved);
      if (movedDay < weekStart || movedDay > weekEnd) continue;
      out.push({
        startsAt: moved.toISOString(),
        endsAt: new Date(moved.getTime() + item.minutes * 60_000).toISOString(),
        label,
      });
    }
  }
  return out.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

// Past-week and upcoming-week totals for the digest, counted like the
// dashboard month summary (tutorMonthStats / tutorPeriodStats in
// src/lib/domain.ts): a lesson is a confirmed booking or a regular occurrence
// that was not cancelled and not marked as a no-show; its income is the
// lesson-type price (no type: counted as a lesson, left out of the sum). The
// old row of a rescheduled booking is neither a lesson nor a cancellation.
// A regular lesson of a former student counts only once it has ended.
export type DigestStatsBooking = {
  id: string;
  startsAt: string;
  status: string;
  cancelReason: string | null;
  paidVia: string | null;
  priceIls: number | null;
};
export type DigestStatsSeries = {
  id: string;
  weekday: number;
  startMin: number;
  minutes: number;
  firstDay: string;
  lastDay: string | null;
  active: boolean;
  priceIls: number | null;
};
export type DigestStatsOccurrence = {
  seriesId: string;
  // The series day the occurrence belongs to (the key of its mark).
  day: string;
  startsAt: string;
  endsAt: string;
  cancelled: boolean;
  active: boolean;
  priceIls: number | null;
};
export type DigestWeekStats = { lessons: number; cancellations: number; incomeIls: number; unpriced: number };
export type DigestTotals = {
  past: DigestWeekStats & { from: string; to: string };
  upcoming: DigestWeekStats & { from: string; to: string; pending: number };
};

/** Past week: the 7 days before weekStart. Upcoming: weekStart and the 6 days after. */
export function digestRange(weekStart: string): { pastFrom: string; pastTo: string; upFrom: string; upTo: string } {
  return { pastFrom: addDays(weekStart, -7), pastTo: addDays(weekStart, -1), upFrom: weekStart, upTo: addDays(weekStart, 6) };
}

/** Series occurrences whose actual Israel day is in [from, to], cancelled ones included. Mirrors expandSeries. */
export function digestStatsOccurrences(
  series: readonly DigestStatsSeries[],
  entries: readonly DigestEntry[],
  timeOff: readonly DigestTimeOff[],
  from: string,
  to: string,
): DigestStatsOccurrence[] {
  const out: DigestStatsOccurrence[] = [];
  const at = (item: DigestStatsSeries, day: string, start: Date, cancelled: boolean) => ({
    seriesId: item.id,
    day,
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + item.minutes * 60_000).toISOString(),
    cancelled,
    active: item.active,
    priceIls: item.priceIls,
  });
  for (const item of series) {
    const first = item.firstDay > from ? item.firstDay : from;
    const last = item.lastDay !== null && item.lastDay < to ? item.lastDay : to;
    for (let day = first; day <= last; day = addDays(day, 1)) {
      if (weekdayOf(day) !== item.weekday || isOff(day, timeOff)) continue;
      const entry = entries.find((row) => row.seriesId === item.id && row.occurrenceDay === day);
      if (entry?.movedTo) continue;
      out.push(at(item, day, zonedToUtc(day, item.startMin), entry?.cancelled ?? false));
    }
    for (const entry of entries) {
      if (entry.seriesId !== item.id || !entry.movedTo) continue;
      const day = entry.occurrenceDay;
      if (day < item.firstDay || (item.lastDay !== null && day > item.lastDay) || weekdayOf(day) !== item.weekday) continue;
      const moved = new Date(entry.movedTo);
      const movedDay = israelDay(moved);
      if (movedDay < from || movedDay > to) continue;
      out.push(at(item, day, moved, entry.cancelled));
    }
  }
  return out;
}

function weekStats(
  input: {
    bookings: readonly DigestStatsBooking[];
    occurrences: readonly DigestStatsOccurrence[];
    bookingMarks: ReadonlyMap<string, string>;
    lessonMarks: ReadonlyMap<string, string>;
  },
  from: string,
  to: string,
  now: Date,
): DigestWeekStats {
  const stats: DigestWeekStats = { lessons: 0, cancellations: 0, incomeIls: 0, unpriced: 0 };
  const inRange = (iso: string) => {
    const day = israelDay(new Date(iso));
    return from <= day && day <= to;
  };
  const take = (cancelled: boolean, mark: string | null, price: number | null) => {
    if (cancelled) {
      stats.cancellations += 1;
      return;
    }
    if (mark === 'no_show') return;
    stats.lessons += 1;
    if (price === null) stats.unpriced += 1;
    else stats.incomeIls += price;
  };
  for (const booking of input.bookings) {
    if (!inRange(booking.startsAt)) continue;
    if (booking.status !== 'confirmed' && booking.status !== 'cancelled') continue;
    if (booking.status === 'cancelled' && booking.cancelReason === 'rescheduled') continue;
    take(booking.status === 'cancelled', input.bookingMarks.get(booking.id) ?? booking.paidVia, booking.priceIls);
  }
  for (const item of input.occurrences) {
    if (!inRange(item.startsAt)) continue;
    if (!item.active && Date.parse(item.endsAt) > now.getTime()) continue;
    take(item.cancelled, input.lessonMarks.get(`${item.seriesId}|${item.day}`) ?? null, item.priceIls);
  }
  return stats;
}

export function digestTotals(input: {
  weekStart: string;
  now: Date;
  bookings: readonly DigestStatsBooking[];
  occurrences: readonly DigestStatsOccurrence[];
  bookingMarks: ReadonlyMap<string, string>;
  lessonMarks: ReadonlyMap<string, string>;
}): DigestTotals {
  const range = digestRange(input.weekStart);
  const pending = input.bookings.filter((booking) => {
    if (booking.status !== 'pending') return false;
    const day = israelDay(new Date(booking.startsAt));
    return range.upFrom <= day && day <= range.upTo;
  }).length;
  return {
    past: { from: range.pastFrom, to: range.pastTo, ...weekStats(input, range.pastFrom, range.pastTo, input.now) },
    upcoming: {
      from: range.upFrom,
      to: range.upTo,
      pending,
      ...weekStats(input, range.upFrom, range.upTo, input.now),
    },
  };
}

export function formatShekels(n: number): string {
  return `₪${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

function countWord(n: number, one: string, many: string): string {
  return n === 1 ? one : `${n} ${many}`;
}

/** "4 שיעורים, הכנסה של ₪600, ביטול אחד". Also a WhatsApp variable, so one line. */
export function digestPastPhrase(past: DigestWeekStats): string {
  const parts = [
    past.lessons === 0
      ? 'לא היו שיעורים'
      : `${countWord(past.lessons, 'שיעור אחד', 'שיעורים')}, הכנסה של ${formatShekels(past.incomeIls)}`,
  ];
  if (past.cancellations > 0) parts.push(countWord(past.cancellations, 'ביטול אחד', 'ביטולים'));
  return parts.join(', ');
}

/** "3 שיעורים, הכנסה צפויה של ₪450, בקשה אחת מחכה לאישור". */
export function digestUpcomingPhrase(upcoming: DigestWeekStats & { pending: number }): string {
  const parts = [
    upcoming.lessons === 0
      ? 'אין שיעורים מתוכננים'
      : `${countWord(upcoming.lessons, 'שיעור אחד', 'שיעורים')}, הכנסה צפויה של ${formatShekels(upcoming.incomeIls)}`,
  ];
  if (upcoming.pending > 0) {
    parts.push(upcoming.pending === 1 ? 'בקשה אחת מחכה לאישור' : `${upcoming.pending} בקשות מחכות לאישור`);
  }
  return parts.join(', ');
}

function line(day: string, range: { plain: string; html: string }, who: string, detail: string): { plain: string; html: string } {
  const when = dayLabel(day);
  const person = who ? ` · ${who}` : '';
  const personHtml = who ? ` · ${escapeHtml(who)}` : '';
  const extra = detail ? ` · ${detail}` : '';
  const extraHtml = detail ? ` · ${escapeHtml(detail)}` : '';
  return {
    plain: `${when} · ${range.plain}${person}${extra}`,
    html: `${escapeHtml(when)} · ${range.html}${personHtml}${extraHtml}`,
  };
}

export function weeklyDigestContent(input: {
  weekStart: string;
  rules: readonly DigestRule[];
  timeOff: readonly DigestTimeOff[];
  bookings: readonly DigestBooking[];
  series: readonly DigestSeries[];
  entries: readonly DigestEntry[];
}): WeeklyDigestContent {
  const weekEnd = addDays(input.weekStart, 7);
  const inWeek = (iso: string) => {
    const day = israelDay(new Date(iso));
    return day >= input.weekStart && day < weekEnd;
  };
  const bookings = input.bookings.filter((booking) => inWeek(booking.startsAt));
  const seriesLessons = digestSeriesLessons(input.series, input.entries, input.timeOff, input.weekStart);
  const lessonLines: { plain: string; html: string; at: string }[] = [];
  const requestLines: { plain: string; html: string; at: string }[] = [];

  for (const booking of bookings) {
    const day = israelDay(new Date(booking.startsAt));
    const range = onDay(booking.startsAt, booking.endsAt, day);
    if (!range) continue;
    const formatted = ltrRange(range.startMin, range.endMin);
    const built = line(day, formatted, named(booking.studentName), booking.lessonName.trim());
    const bucket = booking.status === 'pending' ? requestLines : lessonLines;
    if (booking.status === 'pending' || booking.status === 'confirmed') bucket.push({ ...built, at: booking.startsAt });
  }
  for (const lesson of seriesLessons) {
    const day = israelDay(new Date(lesson.startsAt));
    const range = onDay(lesson.startsAt, lesson.endsAt, day);
    if (!range) continue;
    const built = line(day, ltrRange(range.startMin, range.endMin), lesson.label, 'שיעור קבוע');
    lessonLines.push({ ...built, at: lesson.startsAt });
  }
  lessonLines.sort((a, b) => a.at.localeCompare(b.at));
  requestLines.sort((a, b) => a.at.localeCompare(b.at));

  const openLines: { plain: string; html: string }[] = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(input.weekStart, i);
    const weekday = weekdayOf(day);
    const rules = input.rules
      .filter((rule) => rule.weekday === weekday)
      .map((rule) => ({ startMin: rule.startMin, endMin: rule.endMin }));
    if (rules.length === 0) continue;
    const when = dayLabel(day);
    if (isOff(day, input.timeOff)) {
      openLines.push({ plain: `${when} · יום חופש`, html: `${escapeHtml(when)} · יום חופש` });
      continue;
    }
    const busy: MinuteRange[] = [];
    for (const booking of bookings) {
      if (booking.status !== 'pending' && booking.status !== 'confirmed') continue;
      const range = onDay(booking.startsAt, booking.endsAt, day);
      if (range) busy.push(range);
    }
    for (const lesson of seriesLessons) {
      const range = onDay(lesson.startsAt, lesson.endsAt, day);
      if (range) busy.push(range);
    }
    const open = subtractRanges(rules, busy);
    if (open.length === 0) {
      openLines.push({ plain: `${when} · אין שעה פנויה`, html: `${escapeHtml(when)} · אין שעה פנויה` });
      continue;
    }
    const plain = open.map((range) => ltrRange(range.startMin, range.endMin).plain).join(', ');
    const html = open.map((range) => ltrRange(range.startMin, range.endMin).html).join(', ');
    openLines.push({ plain: `${when} · ${plain}`, html: `${escapeHtml(when)} · ${html}` });
  }

  return {
    lessonLines: lessonLines.map((item) => item.plain),
    lessonHtml: lessonLines.map((item) => item.html),
    requestLines: requestLines.map((item) => item.plain),
    requestHtml: requestLines.map((item) => item.html),
    openLines: openLines.map((item) => item.plain),
    openHtml: openLines.map((item) => item.html),
    lessonCount: lessonLines.length,
  };
}

function button(href: string, label: string): string {
  const style =
    'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;';
  return `<p dir="rtl" style="direction:rtl;text-align:center"><a href="${escapeHtml(href)}" style="${style}">${label}</a></p>`;
}

export function buildPendingNudgeEmail(input: {
  tutorName: string;
  studentName: string;
  lessonName: string;
  startsAt: string;
  endsAt: string;
}): { subject: string; text: string; html: string } {
  const subject = 'יש לך בקשה שמחכה לאישור';
  const tutor = named(input.tutorName);
  const greeting = tutor ? `שלום ${tutor},` : 'שלום,';
  const greetingHtml = tutor ? `שלום ${escapeHtml(tutor)},` : 'שלום,';
  const day = israelDay(new Date(input.startsAt));
  const range = onDay(input.startsAt, input.endsAt, day) ?? { startMin: 0, endMin: 0 };
  const formatted = ltrRange(range.startMin, range.endMin);
  const student = named(input.studentName);
  const lesson = input.lessonName.trim();
  const withStudent = student ? ` עם ${student}` : '';
  const withStudentHtml = student ? ` עם ${escapeHtml(student)}` : '';
  const lessonBit = lesson ? `השיעור "${lesson}"` : 'השיעור';
  const lessonHtml = lesson ? `השיעור &quot;${escapeHtml(lesson)}&quot;` : 'השיעור';
  const when = `${lessonBit}${withStudent} ב${dayLabel(day)} בשעות ${formatted.plain}`;
  const whenHtml = `${lessonHtml}${withStudentHtml} ב${escapeHtml(dayLabel(day))} בשעות ${formatted.html}`;
  const close = 'אם לא תתקבל תשובה, הבקשה תיסגר אוטומטית.';
  const url = `${PUBLIC_APP_BASE}/dashboard`;
  const plain = [greeting, '', 'יש לך בקשה שמחכה לאישור.', when, close, '', `ללוח הניהול: ${url}`, '', 'Leenk'].join('\n');
  const html = wrapRtlEmailHtml(
    [
      pRtl(greetingHtml),
      pRtl('יש לך בקשה שמחכה לאישור.'),
      pRtl(whenHtml),
      pRtl(close),
      button(url, 'ללוח הניהול'),
      pRtl('Leenk'),
    ].join('\n'),
  );
  return { subject, text: rlmPlainText(plain), html };
}

export function buildWeeklyDigestEmail(input: {
  tutorName: string;
  weekStart: string;
  rules: readonly DigestRule[];
  timeOff: readonly DigestTimeOff[];
  bookings: readonly DigestBooking[];
  series: readonly DigestSeries[];
  entries: readonly DigestEntry[];
  totals: DigestTotals;
}): { subject: string; text: string; html: string; lessonCount: number } {
  const subject = 'הסיכום השבועי שלך ב־Leenk';
  const content = weeklyDigestContent(input);
  const tutor = named(input.tutorName);
  const greeting = tutor ? `שלום ${tutor},` : 'שלום,';
  const greetingHtml = tutor ? `שלום ${escapeHtml(tutor)},` : 'שלום,';
  const intro = `זה הסיכום של השבוע שעבר ושל השבוע שמתחיל ב${dayLabel(input.weekStart)}.`;
  const introHtml = `זה הסיכום של השבוע שעבר ושל השבוע שמתחיל ב${escapeHtml(dayLabel(input.weekStart))}.`;
  const past = digestPastPhrase(input.totals.past);
  const upcoming = digestUpcomingPhrase(input.totals.upcoming);
  const lessons = content.lessonLines.length > 0 ? content.lessonLines : ['אין שיעורים בשבוע הקרוב.'];
  const lessonsHtml = content.lessonHtml.length > 0 ? content.lessonHtml : ['אין שיעורים בשבוע הקרוב.'];
  const open = content.openLines.length > 0 ? content.openLines : ['אין שעות פנויות בשבוע הקרוב.'];
  const openHtml = content.openHtml.length > 0 ? content.openHtml : ['אין שעות פנויות בשבוע הקרוב.'];
  const url = WEEKLY_SUMMARY_URL;
  const plainParts = [greeting, '', intro, '', 'השבוע שעבר', past, '', 'השבוע הקרוב', upcoming, '', 'שיעורים', ...lessons];
  if (content.requestLines.length > 0) plainParts.push('', 'בקשות שמחכות', ...content.requestLines);
  plainParts.push(
    '',
    'שעות פנויות',
    ...open,
    '',
    'אפשר לכבות את הסיכום השבועי בפרופיל.',
    '',
    `הסיכום באפליקציה: ${url}`,
    '',
    'Leenk',
  );
  const htmlParts = [
    pRtl(greetingHtml),
    pRtl(introHtml),
    pRtl('השבוע שעבר'),
    pRtl(escapeHtml(past)),
    pRtl('השבוע הקרוב'),
    pRtl(escapeHtml(upcoming)),
    pRtl('שיעורים'),
    ...lessonsHtml.map((item) => pRtl(item)),
  ];
  if (content.requestLines.length > 0) {
    htmlParts.push(pRtl('בקשות שמחכות'), ...content.requestHtml.map((item) => pRtl(item)));
  }
  htmlParts.push(
    pRtl('שעות פנויות'),
    ...openHtml.map((item) => pRtl(item)),
    pRtl('אפשר לכבות את הסיכום השבועי בפרופיל.'),
    button(url, 'לסיכום באפליקציה'),
    pRtl('Leenk'),
  );
  return {
    subject,
    text: rlmPlainText(plainParts.join('\n')),
    html: wrapRtlEmailHtml(htmlParts.join('\n')),
    lessonCount: content.lessonCount,
  };
}
