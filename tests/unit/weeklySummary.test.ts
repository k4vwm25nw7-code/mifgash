/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import type { LessonEntry, LessonMark, LessonSeries, MonthStatsBooking } from '../../src/lib/domain.ts';
import {
  heldLessonLine,
  pastWeekLines,
  scheduledLessonLine,
  upcomingWeekLines,
  weeklyMoney,
  weeklySummary,
  weeklySummaryHint,
  type SummaryInput,
  type WeeklyMoneyInput,
} from '../../src/lib/weeklySummary.ts';
import { WEEKLY_SUMMARY_URL } from '../../supabase/functions/send-tutor-notices/notices.ts';
import {
  buildWeeklyDigestEmail,
  digestPastLines,
  digestUpcomingLines,
  digestWeekMoney,
  weeklyDigestCandidate,
  weeklyDigestContent,
  type DigestBooking,
  type DigestEntry,
  type DigestSeries,
} from '../../supabase/functions/send-tutor-notices/proAutomations.ts';
import { digestWhatsAppKey, whatsappVariables, type WhatsAppTemplateDef } from '../../supabase/functions/send-tutor-notices/whatsapp.ts';
import { deliverNotice, type TwilioConfig } from '../../supabase/functions/send-tutor-notices/whatsappSend.ts';

// Sunday 20 Dec 2026, 08:00 Israel (UTC+2).
const SUNDAY_8AM = new Date('2026-12-20T06:00:00.000Z');
const WEEK = '2026-12-20';

const series: LessonSeries = {
  id: 'series-1',
  tutor_id: 'tutor-1',
  tutor_student_id: 'student-1',
  weekday: 1,
  start_min: 16 * 60,
  minutes: 60,
  lesson_type_id: null,
  first_day: '2026-12-01',
  last_day: null,
};

function input(overrides: Partial<SummaryInput> = {}): SummaryInput {
  return {
    now: SUNDAY_8AM,
    rules: [
      { weekday: 0, start_min: 9 * 60, end_min: 13 * 60 },
      { weekday: 1, start_min: 15 * 60, end_min: 19 * 60 },
    ],
    timeOff: [],
    bookings: [
      // Sunday 10:00-11:00 Israel, confirmed.
      { id: 'b1', starts_at: '2026-12-20T08:00:00.000Z', ends_at: '2026-12-20T09:00:00.000Z', status: 'confirmed', student_name: 'תלמיד/ה' },
      // Sunday 12:00-12:45, waiting.
      { id: 'b2', starts_at: '2026-12-20T10:00:00.000Z', ends_at: '2026-12-20T10:45:00.000Z', status: 'pending', student_name: 'יונתן' },
      // Cancelled and next-week rows are left out.
      { id: 'b3', starts_at: '2026-12-21T14:00:00.000Z', ends_at: '2026-12-21T15:00:00.000Z', status: 'cancelled', student_name: 'רון' },
      { id: 'b4', starts_at: '2026-12-27T08:00:00.000Z', ends_at: '2026-12-27T09:00:00.000Z', status: 'confirmed', student_name: 'רון' },
    ],
    students: [{ id: 'student-1', name: 'נועה', active: true }],
    series: [series],
    entries: [],
    ...overrides,
  };
}

describe('in-app weekly summary', () => {
  it('lists the next 7 days with lessons, requests and open hours', () => {
    const summary = weeklySummary(input());
    assert.equal(summary.from, WEEK);
    assert.equal(summary.to, '2026-12-26');
    assert.equal(summary.days.length, 7);
    assert.equal(summary.lessonCount, 2);
    assert.equal(summary.requestCount, 1);

    const [sunday, monday, tuesday] = summary.days;
    assert.deepEqual(
      sunday.lessons.map((l) => [l.name, l.regular]),
      [['ללא שם', false]],
    );
    assert.equal(sunday.requests[0].name, 'יונתן');
    // 09:00-13:00 minus 10:00-11:00 and 12:00-12:45.
    assert.deepEqual(sunday.open, [
      { startMin: 9 * 60, endMin: 10 * 60 },
      { startMin: 11 * 60, endMin: 12 * 60 },
      { startMin: 12 * 60 + 45, endMin: 13 * 60 },
    ]);
    assert.deepEqual(
      monday.lessons.map((l) => [l.name, l.regular]),
      [['נועה', true]],
    );
    assert.deepEqual(monday.open, [
      { startMin: 15 * 60, endMin: 16 * 60 },
      { startMin: 17 * 60, endMin: 19 * 60 },
    ]);
    assert.equal(tuesday.works, false);
    assert.equal(summary.openMinutes, 60 + 60 + 15 + 60 + 120);
  });

  it('drops hours that already passed today, rounded up to the grid', () => {
    // Sunday 11:05 Israel.
    const summary = weeklySummary(input({ now: new Date('2026-12-20T09:05:00.000Z') }));
    assert.deepEqual(summary.days[0].open, [
      { startMin: 11 * 60 + 15, endMin: 12 * 60 },
      { startMin: 12 * 60 + 45, endMin: 13 * 60 },
    ]);
  });

  it('leaves out cancelled lessons, former students and days off', () => {
    const cancelled: LessonEntry = {
      id: 'e1',
      series_id: series.id,
      occurrence_day: '2026-12-21',
      cancelled: true,
      moved_to: null,
      note: '',
    };
    assert.equal(weeklySummary(input({ entries: [cancelled] })).days[1].lessons.length, 0);
    assert.equal(
      weeklySummary(input({ students: [{ id: 'student-1', name: 'נועה', active: false }] })).days[1].lessons.length,
      0,
    );
    const off = weeklySummary(input({ timeOff: [{ first_day: '2026-12-21', last_day: '2026-12-21' }] }));
    assert.equal(off.days[1].off, true);
    assert.deepEqual(off.days[1].open, []);
    assert.equal(off.days[1].lessons.length, 0);
  });

  it('counts the same lessons as the Sunday message', () => {
    const app = weeklySummary(input());
    const mail = weeklyDigestContent({
      weekStart: WEEK,
      rules: input().rules.map((r) => ({ weekday: r.weekday, startMin: r.start_min, endMin: r.end_min })),
      timeOff: [],
      bookings: input().bookings.map((b) => ({
        startsAt: b.starts_at,
        endsAt: b.ends_at,
        status: b.status,
        studentName: b.student_name,
        lessonName: '',
      })),
      series: [
        {
          id: series.id,
          studentName: 'נועה',
          weekday: series.weekday,
          startMin: series.start_min,
          minutes: series.minutes,
          firstDay: series.first_day,
          lastDay: series.last_day,
          active: true,
        },
      ],
      entries: [],
    });
    assert.equal(app.lessonCount, mail.lessonCount);
  });

  it('sums up the week in one line', () => {
    assert.equal(
      weeklySummaryHint({ lessonCount: 2, requestCount: 1, openMinutes: 315 }),
      '7 הימים הקרובים: 2 שיעורים, בקשה אחת מחכה, 5 שעות פנויות',
    );
    assert.equal(
      weeklySummaryHint({ lessonCount: 0, requestCount: 0, openMinutes: 0 }),
      '7 הימים הקרובים: אין שיעורים, אין שעות פנויות',
    );
    assert.equal(
      weeklySummaryHint({ lessonCount: 1, requestCount: 3, openMinutes: 60 }),
      '7 הימים הקרובים: שיעור אחד, 3 בקשות מחכות, שעה פנויה',
    );
  });
});

describe('weekly digest delivery', () => {
  const twilio: TwilioConfig = { accountSid: 'ACtest', apiKeySid: 'SKtest', apiKeySecret: 'secret-test', messagingServiceSid: 'MGtest' };
  const pro = { id: 'pro-1', email: 'pro@example.co.il', phone: '+972501234567', phone_confirmed_at: '2026-12-01T00:00:00.000Z' };
  const catalog = JSON.parse(readFileSync(new URL('../../supabase/whatsapp-templates.json', import.meta.url), 'utf8')) as {
    templates: WhatsAppTemplateDef[];
  };
  const template = catalog.templates.find((t) => t.key === 'tutor_weekly_digest');
  const variables = whatsappVariables('tutor_weekly_digest', { tutorName: 'דנה כהן', lessonCount: 3 });

  async function deliver(flagOn: boolean, fetchImpl: typeof fetch) {
    const emails: string[] = [];
    const result = await deliverNotice({
      flagOn,
      twilio,
      contentSid: template?.content_sid ?? null,
      user: pro,
      optedIn: true,
      templateKey: 'tutor_weekly_digest',
      variables,
      email: pro.email,
      fetchImpl,
      sendEmail: async () => {
        emails.push('digest');
      },
    });
    return { result, emails };
  }

  it('sends nothing to a pro who did not opt in, or to a demo profile', () => {
    assert.equal(weeklyDigestCandidate(false, false), false);
    assert.equal(weeklyDigestCandidate(true, true), false);
    assert.equal(weeklyDigestCandidate(true, false), true);
  });

  it('uses an approved-template SID and only the first name, the count and the link', () => {
    assert.match(template?.content_sid ?? '', /^HX[0-9a-f]{32}$/);
    assert.equal(template?.category, 'UTILITY');
    assert.deepEqual(variables, { '1': 'דנה', '2': '3', '3': WEEKLY_SUMMARY_URL });
    assert.equal(WEEKLY_SUMMARY_URL, 'https://mifgash-il.pages.dev/weekly-summary');
    assert.equal(whatsappVariables('tutor_weekly_digest', { tutorName: '' })['1'], 'וברכה');
    assert.equal(whatsappVariables('tutor_weekly_digest', {})['2'], '0');
  });

  it('keeps the approved template until the past-and-upcoming template has a SID', () => {
    const v2 = catalog.templates.find((item) => item.key === 'tutor_weekly_digest_v2');
    assert.equal(v2?.category, 'UTILITY');
    assert.equal(v2?.content_sid ?? null, null);
    assert.match(v2?.body ?? '', /שבוע שעבר/);
    assert.match(v2?.body ?? '', /שבוע קרוב/);
    assert.match(v2?.body ?? '', /Leenk/);
    assert.equal(digestWhatsAppKey(false), 'tutor_weekly_digest');
    assert.equal(digestWhatsAppKey(true), 'tutor_weekly_digest_v2');
    const variables = whatsappVariables('tutor_weekly_digest_v2', {
      tutorName: 'דנה כהן',
      pastLessonCount: 4,
      pastPaidIls: 1500,
      upcomingLessonCount: 1,
      upcomingExpectedIls: 0,
      pastCancellations: 2,
      upcomingPending: 1,
    });
    assert.equal(variables['1'], 'דנה');
    assert.equal(variables['2'], '4 שיעורים שהתקיימו');
    assert.equal(variables['3'], '1500');
    assert.equal(variables['4'], 'שיעור אחד');
    assert.equal(variables['5'], '0');
    assert.match(variables['6'], /2 ביטולים/);
    assert.match(variables['6'], /בקשה אחת מחכה/);
    assert.equal(variables['7'], WEEKLY_SUMMARY_URL);
    assert.equal(whatsappVariables('tutor_weekly_digest_v2', {})['6'], 'בהצלחה.');
  });

  it('sends one WhatsApp message and no email when WhatsApp is on', async () => {
    const posts: string[] = [];
    const { result, emails } = await deliver(true, async (url) => {
      posts.push(String(url));
      return new Response('', { status: 201 });
    });
    assert.equal(result, 'sent');
    assert.equal(posts.length, 1);
    assert.deepEqual(emails, []);
  });

  it('falls back to email while WhatsApp is off or when the send fails', async () => {
    const off = await deliver(false, async () => {
      throw new Error('should not call Twilio');
    });
    assert.equal(off.result, 'sent');
    assert.deepEqual(off.emails, ['digest']);

    const failed = await deliver(true, async () => new Response('{"code":63016}', { status: 400 }));
    assert.equal(failed.result, 'sent');
    assert.deepEqual(failed.emails, ['digest']);
  });
});

// Sunday 20 Dec 2026, 08:00 Israel (UTC+2). Past window is 13–19 Dec.
const MONEY_NOW = new Date('2026-12-20T06:00:00.000Z');

describe('past and upcoming week money', () => {
  const prices = new Map<string, number>([
    ['lt', 100],
    ['big', 1500],
    ['free', 0],
  ]);

  const monday: LessonSeries = {
    id: 'mon',
    tutor_id: 'tutor-1',
    tutor_student_id: 'active-1',
    weekday: 1,
    start_min: 16 * 60,
    minutes: 60,
    lesson_type_id: 'lt',
    first_day: '2026-12-01',
    last_day: null,
  };
  const tuesday: LessonSeries = {
    ...monday,
    id: 'tue',
    tutor_student_id: 'former-1',
    weekday: 2,
  };
  const thursday: LessonSeries = {
    ...monday,
    id: 'thu',
    weekday: 4,
    lesson_type_id: 'big',
  };

  function booking(partial: Partial<MonthStatsBooking> & Pick<MonthStatsBooking, 'id' | 'starts_at' | 'status'>): MonthStatsBooking {
    return {
      ends_at: new Date(Date.parse(partial.starts_at) + 3_600_000).toISOString(),
      student_profile_id: 's1',
      student_name: 'נועה',
      lesson_type_id: 'lt',
      cancel_reason: null,
      paid_via: null,
      ...partial,
    };
  }

  const bookings: MonthStatsBooking[] = [
    // Just before the past window (12 Dec 23:59 Israel).
    booking({ id: 'too-early', status: 'confirmed', starts_at: '2026-12-12T21:59:00.000Z', lesson_type_id: 'big' }),
    // First minute of the past window (13 Dec 00:00), marked paid via the booking column.
    booking({ id: 'edge-in', status: 'confirmed', starts_at: '2026-12-12T22:00:00.000Z', paid_via: 'bit' }),
    // Cancelled, and the paid mark it kept must not become income.
    booking({ id: 'cancelled', status: 'cancelled', starts_at: '2026-12-16T08:00:00.000Z', paid_via: 'bit', cancel_reason: 'student_cancelled' }),
    // A move's old row is neither a lesson nor a cancellation.
    booking({ id: 'moved', status: 'cancelled', starts_at: '2026-12-17T08:00:00.000Z', cancel_reason: 'rescheduled' }),
    booking({ id: 'declined', status: 'declined', starts_at: '2026-12-18T08:00:00.000Z' }),
    booking({ id: 'noshow', status: 'confirmed', starts_at: '2026-12-18T10:00:00.000Z' }),
    booking({ id: 'unpriced', status: 'confirmed', starts_at: '2026-12-18T12:00:00.000Z', lesson_type_id: null }),
    booking({ id: 'free', status: 'confirmed', starts_at: '2026-12-18T14:00:00.000Z', lesson_type_id: 'free' }),
    booking({ id: 'unpaid', status: 'confirmed', starts_at: '2026-12-19T08:00:00.000Z', lesson_type_id: 'big' }),
    // Last minute of the past window (19 Dec 23:00–20 Dec 00:00).
    booking({ id: 'past-late', status: 'confirmed', starts_at: '2026-12-19T21:00:00.000Z', ends_at: '2026-12-19T22:00:00.000Z' }),
    // Today, so it belongs to the coming week. Not ended yet at 08:00.
    booking({ id: 'today', status: 'confirmed', starts_at: '2026-12-20T08:00:00.000Z', lesson_type_id: 'big' }),
    booking({ id: 'pending', status: 'pending', starts_at: '2026-12-22T08:00:00.000Z', lesson_type_id: 'big' }),
    booking({ id: 'pending-2', status: 'pending', starts_at: '2026-12-23T08:00:00.000Z' }),
    // Last minute of the coming week (26 Dec 23:59).
    booking({ id: 'week-end', status: 'confirmed', starts_at: '2026-12-26T21:59:00.000Z', lesson_type_id: 'free' }),
    // 27 Dec 00:00, outside.
    booking({ id: 'next', status: 'confirmed', starts_at: '2026-12-26T22:00:00.000Z', lesson_type_id: 'big' }),
  ];

  const entries: LessonEntry[] = [
    { id: 'e-cancel', series_id: 'wed', occurrence_day: '2026-12-16', cancelled: true, moved_to: null, note: '' },
    { id: 'e-move', series_id: 'thu', occurrence_day: '2026-12-17', cancelled: false, moved_to: '2026-12-18T08:00:00.000Z', note: '' },
  ];
  const wednesday: LessonSeries = { ...monday, id: 'wed', weekday: 3, lesson_type_id: 'lt' };

  const students = [
    { id: 'active-1', name: 'נועה', active: true },
    { id: 'former-1', name: 'יונתן', active: false },
  ];
  const series = [monday, tuesday, wednesday, thursday];
  const timeOff = [{ first_day: '2026-12-21', last_day: '2026-12-21' }];
  const bookingMarks = new Map<string, LessonMark>([
    ['noshow', 'no_show'],
    ['free', 'cash'],
    ['past-late', 'paybox'],
  ]);
  const lessonMarks = new Map<string, LessonMark>([
    ['mon|2026-12-14', 'cash'],
    ['thu|2026-12-17', 'bit'],
  ]);

  function appInput(now = MONEY_NOW): WeeklyMoneyInput {
    return {
      now,
      timeOff,
      bookings,
      students,
      series,
      entries,
      bookingMarks,
      lessonMarks,
      prices,
    };
  }

  function digestBookings(rows: readonly MonthStatsBooking[]): DigestBooking[] {
    return rows.map((row) => ({
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      status: row.status,
      studentName: row.student_name,
      lessonName: '',
      cancelReason: row.cancel_reason,
      paidVia: row.paid_via,
      mark: bookingMarks.get(row.id) ?? null,
      priceIls: row.lesson_type_id === null || !prices.has(row.lesson_type_id) ? null : (prices.get(row.lesson_type_id) ?? null),
    }));
  }

  function digestSeries(rows: readonly LessonSeries[], activeIds: ReadonlySet<string>): DigestSeries[] {
    return rows.map((row) => ({
      id: row.id,
      studentName: students.find((student) => student.id === row.tutor_student_id)?.name ?? '',
      weekday: row.weekday,
      startMin: row.start_min,
      minutes: row.minutes,
      firstDay: row.first_day,
      lastDay: row.last_day,
      active: activeIds.has(row.tutor_student_id),
      lessonTypeId: row.lesson_type_id,
    }));
  }

  function digestEntries(rows: readonly LessonEntry[]): DigestEntry[] {
    return rows.map((row) => ({
      seriesId: row.series_id,
      occurrenceDay: row.occurrence_day,
      cancelled: row.cancelled,
      movedTo: row.moved_to,
    }));
  }

  function both(now = MONEY_NOW, anchor = '2026-12-20') {
    const app = weeklyMoney(appInput(now), anchor);
    const digest = digestWeekMoney({
      weekStart: anchor,
      now,
      bookings: digestBookings(bookings),
      series: digestSeries(series, new Set(['active-1'])),
      entries: digestEntries(entries),
      timeOff: timeOff.map((span) => ({ firstDay: span.first_day, lastDay: span.last_day })),
      prices,
      lessonMarks,
    });
    return { app, digest };
  }

  function same(now?: Date, anchor?: string) {
    const { app, digest } = both(now, anchor);
    assert.equal(app.past.lessons, digest.past.lessons);
    assert.equal(app.past.cancellations, digest.past.cancellations);
    assert.equal(app.past.paidIls, digest.past.paidIls);
    assert.equal(app.past.expectedIls, digest.past.expectedIls);
    assert.equal(app.upcoming.lessons, digest.upcoming.lessons);
    assert.equal(app.upcoming.expectedIls, digest.upcoming.expectedIls);
    assert.equal(app.upcoming.paidIls, digest.upcoming.paidIls);
    assert.equal(app.pending, digest.pending);
    assert.deepEqual(digestPastLines(digest.past), pastWeekLines(app.past));
    assert.deepEqual(digestUpcomingLines(digest.upcoming, digest.pending), upcomingWeekLines(app.upcoming, app.pending));
    return app;
  }

  it('counts held lessons, paid income and cancellations, and leaves the rest out', () => {
    const money = same();
    // Paid: edge-in 100, Monday regular 100, moved Thursday 1500, free 0, past-late 100.
    // Also a lesson, not paid: the former student's Tuesday and the unmarked 1500.
    // No-show, cancelled, rescheduled, declined, and the day before the window stay out.
    assert.equal(money.past.lessons, 8);
    assert.equal(money.past.paidIls, 1800);
    assert.equal(money.past.expectedIls, 3400);
    assert.equal(money.past.cancellations, 2);
    // Today 1500, Saturday free, Wednesday regular 100, Thursday regular 1500.
    // Monday is a day off. The former student's Tuesday is not in the coming week.
    assert.equal(money.upcoming.lessons, 4);
    assert.equal(money.upcoming.expectedIls, 3100);
    assert.equal(money.pending, 2);
    assert.deepEqual(money.past, { ...money.past, from: '2026-12-13', to: '2026-12-19' });
    assert.deepEqual(money.upcoming, { ...money.upcoming, from: '2026-12-20', to: '2026-12-26' });
    assert.equal(pastWeekLines(money.past)[0], heldLessonLine(8));
    assert.match(pastWeekLines(money.past)[1], /₪1,800/);
    assert.equal(pastWeekLines(money.past)[2], '2 ביטולים');
    assert.equal(upcomingWeekLines(money.upcoming, money.pending)[2], '2 בקשות מחכות');
  });

  it('uses the Israel day, including the summer offset, and drops a lesson that has not ended', () => {
    const summerAnchor = '2026-07-12';
    const summerNow = new Date('2026-07-12T05:00:00.000Z');
    const rows = [
      booking({ id: 'summer-past', status: 'confirmed', starts_at: '2026-07-11T20:59:00.000Z', lesson_type_id: 'lt' }),
      booking({ id: 'summer-next', status: 'confirmed', starts_at: '2026-07-11T21:00:00.000Z', lesson_type_id: 'big' }),
    ];
    const input: WeeklyMoneyInput = { ...appInput(summerNow), bookings: rows, series: [], entries: [], timeOff: [] };
    const app = weeklyMoney(input, summerAnchor);
    const digest = digestWeekMoney({
      weekStart: summerAnchor,
      now: summerNow,
      bookings: digestBookings(rows),
      series: [],
      entries: [],
      timeOff: [],
      prices,
      lessonMarks: new Map(),
    });
    assert.equal(app.past.lessons, 1);
    assert.equal(app.past.paidIls, 0);
    assert.equal(app.past.expectedIls, 100);
    assert.equal(app.upcoming.lessons, 1);
    assert.equal(app.upcoming.expectedIls, 1500);
    assert.equal(digest.past.lessons, app.past.lessons);
    assert.equal(digest.upcoming.expectedIls, app.upcoming.expectedIls);

    const open = booking({
      id: 'still-on',
      status: 'confirmed',
      starts_at: '2026-12-19T21:00:00.000Z',
      ends_at: '2026-12-19T22:30:00.000Z',
      lesson_type_id: 'lt',
      paid_via: 'bit',
    });
    const during = new Date('2026-12-19T21:30:00.000Z');
    const held = weeklyMoney({ ...appInput(during), bookings: [open], series: [], entries: [] }, '2026-12-20');
    assert.equal(held.past.lessons, 0);
    assert.equal(held.past.paidIls, 0);
    const after = weeklyMoney({ ...appInput(MONEY_NOW), bookings: [open], series: [], entries: [] }, '2026-12-20');
    assert.equal(after.past.lessons, 1);
    assert.equal(after.past.paidIls, 100);
  });

  it('reports a week with no lessons as zero income and no cancellation line', () => {
    const empty = weeklyMoney({ ...appInput(), bookings: [], series: [], entries: [], students: [] });
    assert.equal(empty.past.lessons, 0);
    assert.equal(empty.past.paidIls, 0);
    assert.equal(empty.past.cancellations, 0);
    assert.equal(empty.upcoming.lessons, 0);
    assert.equal(empty.upcoming.expectedIls, 0);
    assert.equal(empty.pending, 0);
    assert.deepEqual(pastWeekLines(empty.past), ['אין שיעורים שהתקיימו', 'הכנסה: \u2066₪0\u2069']);
    assert.deepEqual(upcomingWeekLines(empty.upcoming, 0), ['אין שיעורים', 'צפי הכנסה: \u2066₪0\u2069']);
    assert.equal(scheduledLessonLine(1), 'שיעור אחד');
  });

  it('puts both weeks in the Sunday mail, ahead of the day-by-day list', () => {
    const mail = buildWeeklyDigestEmail({
      tutorName: 'דנה',
      weekStart: '2026-12-20',
      now: MONEY_NOW,
      rules: [],
      timeOff: timeOff.map((span) => ({ firstDay: span.first_day, lastDay: span.last_day })),
      bookings: digestBookings(bookings),
      series: digestSeries(series, new Set(['active-1'])),
      entries: digestEntries(entries),
      prices,
      lessonMarks,
    });
    assert.match(mail.text, /השבוע שעבר/);
    assert.match(mail.text, /8 שיעורים שהתקיימו/);
    assert.match(mail.text, /₪1,800/);
    assert.match(mail.text, /2 ביטולים/);
    assert.match(mail.text, /צפי הכנסה/);
    assert.match(mail.text, /2 בקשות מחכות/);
    assert.equal(mail.text.indexOf('השבוע שעבר') < mail.text.indexOf('שיעורים'), true);
    assert.equal(mail.text.includes('תלמיד/ה'), false);
    assert.equal(/[\u0590-\u05FF]\/[\u0590-\u05FF]/.test(mail.text), false);
    assert.equal(mail.money.past.paidIls, 1800);
  });

  it('names both weeks on the dashboard line', () => {
    const money = weeklyMoney(appInput());
    const hint = weeklySummaryHint({ lessonCount: 2, requestCount: 0, openMinutes: 0 }, money.past);
    assert.match(hint, /^7 הימים הקרובים: /);
    assert.match(hint, /שבוע שעבר: 8 שיעורים, הכנסה/);
    assert.match(hint, /₪1,800/);
  });

  it('adds the v2 template without changing policies or deleting rows', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/0081_weekly_digest_past_upcoming.sql', import.meta.url), 'utf8');
    assert.match(sql, /tutor_weekly_digest_v2/);
    assert.match(sql, /on conflict \(key\) do nothing/);
    assert.equal(/drop policy|create policy|delete from|revoke |grant /i.test(sql), false);
  });
});
