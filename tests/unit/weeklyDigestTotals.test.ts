/// <reference types="node" />
// Past-week and upcoming-week totals of the weekly summary: the Sunday digest
// (send-tutor-notices/proAutomations.ts) and the in-app screen (weekTotals in
// src/lib/weeklySummary.ts) must count the same lessons and shekels.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import type { BookingStatus, LessonEntry, LessonMark, LessonSeries, MonthStatsBooking } from '../../src/lib/domain.ts';
import { weekTotals } from '../../src/lib/weeklySummary.ts';
import { WEEKLY_SUMMARY_URL } from '../../supabase/functions/send-tutor-notices/notices.ts';
import {
  buildWeeklyDigestEmail,
  digestPastPhrase,
  digestRange,
  digestStatsOccurrences,
  digestTotals,
  digestUpcomingPhrase,
  formatShekels,
  type DigestEntry,
  type DigestStatsBooking,
  type DigestStatsSeries,
  type DigestTimeOff,
} from '../../supabase/functions/send-tutor-notices/proAutomations.ts';
import {
  validateTemplateCatalog,
  whatsappVariables,
  type WhatsAppTemplateDef,
} from '../../supabase/functions/send-tutor-notices/whatsapp.ts';
import { whatsAppTemplateApproved, type TwilioConfig } from '../../supabase/functions/send-tutor-notices/whatsappSend.ts';

const WEEK = '2026-12-20'; // Sunday; Israel is UTC+2.
const SUNDAY_8AM = new Date('2026-12-20T06:00:00.000Z');
const HOUR = 3_600_000;

let nextId = 0;
function booking(startsAt: string, status: string, extra: Partial<DigestStatsBooking> = {}): DigestStatsBooking {
  nextId += 1;
  return { id: `b${nextId}`, startsAt, status, cancelReason: null, paidVia: null, priceIls: 100, ...extra };
}

function totals(
  bookings: DigestStatsBooking[],
  extra: {
    series?: DigestStatsSeries[];
    entries?: DigestEntry[];
    timeOff?: DigestTimeOff[];
    bookingMarks?: [string, string][];
    lessonMarks?: [string, string][];
    weekStart?: string;
    now?: Date;
  } = {},
) {
  const weekStart = extra.weekStart ?? WEEK;
  const range = digestRange(weekStart);
  return digestTotals({
    weekStart,
    now: extra.now ?? SUNDAY_8AM,
    bookings,
    occurrences: digestStatsOccurrences(extra.series ?? [], extra.entries ?? [], extra.timeOff ?? [], range.pastFrom, range.upTo),
    bookingMarks: new Map(extra.bookingMarks ?? []),
    lessonMarks: new Map(extra.lessonMarks ?? []),
  });
}

const monday: DigestStatsSeries = {
  id: 'ser-1',
  weekday: 1,
  startMin: 16 * 60,
  minutes: 60,
  firstDay: '2026-12-01',
  lastDay: null,
  active: true,
  priceIls: 150,
};

describe('weekly digest ranges', () => {
  it('takes the 7 days before the Sunday and the Sunday with the 6 days after', () => {
    assert.deepEqual(digestRange(WEEK), {
      pastFrom: '2026-12-13',
      pastTo: '2026-12-19',
      upFrom: '2026-12-20',
      upTo: '2026-12-26',
    });
  });

  it('splits the weeks at Israel midnight, not UTC midnight', () => {
    const t = totals([
      booking('2026-12-12T21:30:00.000Z', 'confirmed'), // Sat 12th 23:30 Israel: before the past week
      booking('2026-12-12T22:30:00.000Z', 'confirmed'), // Sun 13th 00:30: past
      booking('2026-12-19T21:59:00.000Z', 'confirmed'), // Sat 19th 23:59: past
      booking('2026-12-19T22:00:00.000Z', 'confirmed'), // Sun 20th 00:00: upcoming
      booking('2026-12-26T21:59:00.000Z', 'confirmed'), // Sat 26th 23:59: upcoming
      booking('2026-12-26T22:00:00.000Z', 'confirmed'), // Sun 27th 00:00: after the upcoming week
    ]);
    assert.equal(t.past.lessons, 2);
    assert.equal(t.upcoming.lessons, 2);
  });

  it('follows the summer clock across the March change', () => {
    // Israel moves to UTC+3 on Friday 27 March 2026.
    const week = '2026-03-29';
    const t = totals(
      [
        booking('2026-03-21T21:59:00.000Z', 'confirmed'), // Sat 21st 23:59 (UTC+2): before
        booking('2026-03-21T22:00:00.000Z', 'confirmed'), // Sun 22nd 00:00: past
        booking('2026-03-28T20:59:00.000Z', 'confirmed'), // Sat 28th 23:59 (UTC+3): past
        booking('2026-03-28T21:00:00.000Z', 'confirmed'), // Sun 29th 00:00: upcoming
      ],
      { weekStart: week, now: new Date('2026-03-29T05:00:00.000Z') },
    );
    assert.equal(t.past.lessons, 2);
    assert.equal(t.upcoming.lessons, 1);
  });
});

describe('weekly digest totals', () => {
  it('leaves out cancelled, declined, pending and rescheduled rows, and counts cancellations once', () => {
    const t = totals([
      booking('2026-12-14T08:00:00.000Z', 'confirmed'),
      booking('2026-12-15T08:00:00.000Z', 'cancelled', { cancelReason: 'student_cancelled' }),
      booking('2026-12-16T08:00:00.000Z', 'cancelled', { cancelReason: 'tutor_cancelled' }),
      booking('2026-12-16T09:00:00.000Z', 'cancelled', { cancelReason: 'rescheduled' }),
      booking('2026-12-17T08:00:00.000Z', 'declined'),
      booking('2026-12-17T09:00:00.000Z', 'pending'),
      booking('2026-12-21T08:00:00.000Z', 'pending'),
      booking('2026-12-22T08:00:00.000Z', 'pending'),
      booking('2026-12-23T08:00:00.000Z', 'cancelled', { cancelReason: 'student_cancelled' }),
    ]);
    assert.deepEqual(t.past, { from: '2026-12-13', to: '2026-12-19', lessons: 1, cancellations: 2, incomeIls: 100, unpriced: 0 });
    assert.equal(t.upcoming.lessons, 0);
    assert.equal(t.upcoming.incomeIls, 0);
    // Only waiting requests in the coming week; the past one is closed by now.
    assert.equal(t.upcoming.pending, 2);
  });

  it('sums lesson-type prices, keeps free lessons, and leaves unpriced lessons and no-shows out of the sum', () => {
    const paid = booking('2026-12-14T08:00:00.000Z', 'confirmed', { priceIls: 180, paidVia: 'bit' });
    const cash = booking('2026-12-14T10:00:00.000Z', 'confirmed', { priceIls: 220 });
    const free = booking('2026-12-15T08:00:00.000Z', 'confirmed', { priceIls: 0 });
    const unpriced = booking('2026-12-15T10:00:00.000Z', 'confirmed', { priceIls: null });
    const noShow = booking('2026-12-16T08:00:00.000Z', 'confirmed', { priceIls: 500 });
    const t = totals([paid, cash, free, unpriced, noShow], {
      bookingMarks: [
        [cash.id, 'cash'],
        [noShow.id, 'no_show'],
      ],
    });
    assert.equal(t.past.lessons, 4);
    assert.equal(t.past.incomeIls, 400);
    assert.equal(t.past.unpriced, 1);
    assert.equal(t.past.cancellations, 0);
  });

  it('adds regular lessons on both weeks, with cancelled ones as cancellations and days off skipped', () => {
    const t = totals([booking('2026-12-21T08:00:00.000Z', 'confirmed', { priceIls: 120 })], {
      series: [monday],
      // Monday 14th cancelled; Monday 28th is outside both weeks.
      entries: [{ seriesId: monday.id, occurrenceDay: '2026-12-14', cancelled: true, movedTo: null }],
      timeOff: [{ firstDay: '2026-12-21', lastDay: '2026-12-21' }],
    });
    assert.equal(t.past.lessons, 0);
    assert.equal(t.past.cancellations, 1);
    assert.equal(t.past.incomeIls, 0);
    // The day off drops the regular lesson but not the app booking.
    assert.equal(t.upcoming.lessons, 1);
    assert.equal(t.upcoming.incomeIls, 120);
  });

  it('counts a moved regular lesson on its new day and a no-show mark by the series day', () => {
    const t = totals([], {
      series: [monday],
      // Monday 14th moved to Sunday 20th 10:00 Israel and marked as a no-show.
      entries: [{ seriesId: monday.id, occurrenceDay: '2026-12-14', cancelled: false, movedTo: '2026-12-20T08:00:00.000Z' }],
      lessonMarks: [[`${monday.id}|2026-12-14`, 'no_show']],
    });
    assert.equal(t.past.lessons, 0);
    assert.equal(t.past.cancellations, 0);
    // Sunday 20th (moved, marked no-show) is left out; Monday 21st counts.
    assert.equal(t.upcoming.lessons, 1);
    assert.equal(t.upcoming.incomeIls, 150);
  });

  it('keeps ended lessons of a former student and drops their future ones', () => {
    const t = totals([], { series: [{ ...monday, active: false }] });
    assert.equal(t.past.lessons, 1);
    assert.equal(t.past.incomeIls, 150);
    assert.equal(t.upcoming.lessons, 0);
  });

  it('reports zero-lesson weeks', () => {
    const t = totals([]);
    assert.deepEqual(t.past, { from: '2026-12-13', to: '2026-12-19', lessons: 0, cancellations: 0, incomeIls: 0, unpriced: 0 });
    assert.equal(t.upcoming.lessons, 0);
    assert.equal(t.upcoming.pending, 0);
  });
});

describe('weekly digest phrases', () => {
  it('writes counts and shekels in Hebrew without slash forms', () => {
    assert.equal(formatShekels(0), '₪0');
    assert.equal(formatShekels(1250), '₪1,250');
    assert.equal(digestPastPhrase({ lessons: 0, cancellations: 0, incomeIls: 0, unpriced: 0 }), 'לא היו שיעורים');
    assert.equal(digestPastPhrase({ lessons: 0, cancellations: 2, incomeIls: 0, unpriced: 0 }), 'לא היו שיעורים, 2 ביטולים');
    assert.equal(digestPastPhrase({ lessons: 1, cancellations: 0, incomeIls: 150, unpriced: 0 }), 'שיעור אחד, הכנסה של ₪150');
    assert.equal(
      digestPastPhrase({ lessons: 4, cancellations: 1, incomeIls: 1600, unpriced: 0 }),
      '4 שיעורים, הכנסה של ₪1,600, ביטול אחד',
    );
    assert.equal(
      digestUpcomingPhrase({ lessons: 0, cancellations: 0, incomeIls: 0, unpriced: 0, pending: 0 }),
      'אין שיעורים מתוכננים',
    );
    assert.equal(
      digestUpcomingPhrase({ lessons: 3, cancellations: 0, incomeIls: 450, unpriced: 0, pending: 1 }),
      '3 שיעורים, הכנסה צפויה של ₪450, בקשה אחת מחכה לאישור',
    );
    assert.equal(
      digestUpcomingPhrase({ lessons: 1, cancellations: 0, incomeIls: 90, unpriced: 0, pending: 2 }),
      'שיעור אחד, הכנסה צפויה של ₪90, 2 בקשות מחכות לאישור',
    );
  });

  it('puts both weeks in the email', () => {
    const t = totals([
      booking('2026-12-14T08:00:00.000Z', 'confirmed', { priceIls: 200 }),
      booking('2026-12-21T08:00:00.000Z', 'confirmed', { priceIls: 300 }),
    ]);
    const mail = buildWeeklyDigestEmail({
      tutorName: 'דנה',
      weekStart: WEEK,
      rules: [],
      timeOff: [],
      bookings: [],
      series: [],
      entries: [],
      totals: t,
    });
    assert.match(mail.text, /השבוע שעבר\n.*שיעור אחד, הכנסה של ₪200/);
    assert.match(mail.text, /השבוע הקרוב\n.*שיעור אחד, הכנסה צפויה של ₪300/);
    assert.match(mail.html, /הכנסה של ₪200/);
    assert.match(mail.html, /הכנסה צפויה של ₪300/);
    assert.equal(/[\u0590-\u05FF]\/[\u0590-\u05FF]/.test(mail.text), false);
  });
});

describe('weekly digest WhatsApp template', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../supabase/whatsapp-templates.json', import.meta.url), 'utf8')) as {
    templates: WhatsAppTemplateDef[];
  };

  it('keeps the older template and adds one with both weeks', () => {
    assert.equal(validateTemplateCatalog(catalog.templates), null);
    const old = catalog.templates.find((t) => t.key === 'tutor_weekly_digest');
    const next = catalog.templates.find((t) => t.key === 'tutor_weekly_digest_v2');
    assert.match(old?.content_sid ?? '', /^HX[0-9a-f]{32}$/);
    assert.equal(next?.name, 'leenk_tutor_weekly_digest_v2');
    assert.equal(next?.category, 'UTILITY');
    assert.match(next?.body ?? '', /Leenk/);
    assert.match(next?.body ?? '', /בשבוע שעבר: \{\{2\}\}/);
    assert.match(next?.body ?? '', /בשבוע הקרוב: \{\{3\}\}/);
    assert.equal(next?.body.includes('/'), false);
  });

  it('fills the first name, both week phrases and the link', () => {
    const variables = whatsappVariables('tutor_weekly_digest_v2', {
      tutorName: 'דנה כהן',
      digestPast: '4 שיעורים, הכנסה של ₪600',
      digestUpcoming: 'אין שיעורים מתוכננים',
    });
    assert.deepEqual(variables, {
      '1': 'דנה',
      '2': '4 שיעורים, הכנסה של ₪600',
      '3': 'אין שיעורים מתוכננים',
      '4': WEEKLY_SUMMARY_URL,
    });
    assert.equal(whatsappVariables('tutor_weekly_digest_v2', {})['2'], 'לא היו שיעורים');
  });

  it('uses the new template only once Meta approved it', async () => {
    const twilio: TwilioConfig = { accountSid: 'ACtest', apiKeySid: 'SKtest', apiKeySecret: 'secret-test', messagingServiceSid: 'MGtest' };
    const answer = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });
    const sid = 'HX00000000000000000000000000000000';
    assert.equal(await whatsAppTemplateApproved(twilio, sid, answer(200, { whatsapp: { status: 'approved' } })), true);
    assert.equal(await whatsAppTemplateApproved(twilio, sid, answer(200, { whatsapp: { status: 'pending' } })), false);
    assert.equal(await whatsAppTemplateApproved(twilio, sid, answer(200, { whatsapp: { status: 'rejected' } })), false);
    assert.equal(await whatsAppTemplateApproved(twilio, sid, answer(404, {})), false);
    assert.equal(
      await whatsAppTemplateApproved(twilio, sid, async () => {
        throw new Error('network');
      }),
      false,
    );
  });
});

describe('weekly totals parity: digest and in-app screen', () => {
  // The digest runs Sunday 08:00, so "today" in the app is the digest week start.
  const prices = new Map([
    ['lt-1', 150],
    ['lt-2', 220],
  ]);
  type Row = { id: string; start: string; status: BookingStatus; type: string | null; reason?: string; paid?: 'bit' | 'paybox' };
  const rows: Row[] = [
    { id: 'p1', start: '2026-12-12T22:30:00.000Z', status: 'confirmed', type: 'lt-1', paid: 'bit' },
    { id: 'p2', start: '2026-12-15T08:00:00.000Z', status: 'confirmed', type: 'lt-2' },
    { id: 'p3', start: '2026-12-16T08:00:00.000Z', status: 'confirmed', type: null },
    { id: 'p4', start: '2026-12-17T08:00:00.000Z', status: 'cancelled', type: 'lt-1', reason: 'student_cancelled' },
    { id: 'p5', start: '2026-12-17T10:00:00.000Z', status: 'cancelled', type: 'lt-1', reason: 'rescheduled' },
    { id: 'p6', start: '2026-12-18T08:00:00.000Z', status: 'confirmed', type: 'lt-1' },
    { id: 'u1', start: '2026-12-19T22:00:00.000Z', status: 'confirmed', type: 'lt-2' },
    { id: 'u2', start: '2026-12-22T08:00:00.000Z', status: 'pending', type: 'lt-1' },
    { id: 'u3', start: '2026-12-24T08:00:00.000Z', status: 'confirmed', type: 'lt-1' },
    { id: 'x1', start: '2026-12-26T22:00:00.000Z', status: 'confirmed', type: 'lt-1' },
  ];
  const bookingMarks: [string, LessonMark][] = [['p6', 'no_show']];
  const series: LessonSeries[] = [
    { id: 's-a', tutor_id: 't', tutor_student_id: 'st-a', weekday: 1, start_min: 16 * 60, minutes: 60, lesson_type_id: 'lt-1', first_day: '2026-12-01', last_day: null },
    { id: 's-b', tutor_id: 't', tutor_student_id: 'st-b', weekday: 3, start_min: 18 * 60, minutes: 45, lesson_type_id: 'lt-2', first_day: '2026-12-01', last_day: null },
    { id: 's-c', tutor_id: 't', tutor_student_id: 'st-c', weekday: 4, start_min: 17 * 60, minutes: 60, lesson_type_id: null, first_day: '2026-12-01', last_day: null },
  ];
  const students = [
    { id: 'st-a', active: true },
    { id: 'st-b', active: false },
    { id: 'st-c', active: true },
  ];
  const entries: LessonEntry[] = [
    { id: 'e1', series_id: 's-a', occurrence_day: '2026-12-14', cancelled: true, moved_to: null, note: '' },
    { id: 'e2', series_id: 's-c', occurrence_day: '2026-12-17', cancelled: false, moved_to: '2026-12-20T09:00:00.000Z', note: '' },
  ];
  const timeOff = [{ first_day: '2026-12-24', last_day: '2026-12-24' }];
  const lessonMarks: [string, LessonMark][] = [['s-a|2026-12-21', 'no_show']];

  it('gives the same counts and shekels on both sides', () => {
    const appBookings: MonthStatsBooking[] = rows.map((r) => ({
      id: r.id,
      status: r.status,
      starts_at: r.start,
      ends_at: new Date(Date.parse(r.start) + HOUR).toISOString(),
      student_profile_id: 'sp',
      student_name: 'נועה',
      lesson_type_id: r.type,
      cancel_reason: r.reason ?? null,
      paid_via: r.paid ?? null,
    }));
    const app = weekTotals({
      now: SUNDAY_8AM,
      bookings: appBookings,
      bookingMarks: new Map(bookingMarks),
      lessonMarks: new Map(lessonMarks),
      prices,
      timeOff,
      students,
      series,
      entries,
    });

    const range = digestRange(WEEK);
    const active = new Map(students.map((s) => [s.id, s.active]));
    const digest = digestTotals({
      weekStart: WEEK,
      now: SUNDAY_8AM,
      bookings: rows.map((r) => ({
        id: r.id,
        startsAt: r.start,
        status: r.status,
        cancelReason: r.reason ?? null,
        paidVia: r.paid ?? null,
        priceIls: r.type ? (prices.get(r.type) ?? null) : null,
      })),
      occurrences: digestStatsOccurrences(
        series.map((s) => ({
          id: s.id,
          weekday: s.weekday,
          startMin: s.start_min,
          minutes: s.minutes,
          firstDay: s.first_day,
          lastDay: s.last_day,
          active: active.get(s.tutor_student_id) === true,
          priceIls: s.lesson_type_id ? (prices.get(s.lesson_type_id) ?? null) : null,
        })),
        entries.map((e) => ({ seriesId: e.series_id, occurrenceDay: e.occurrence_day, cancelled: e.cancelled, movedTo: e.moved_to })),
        timeOff.map((t) => ({ firstDay: t.first_day, lastDay: t.last_day })),
        range.pastFrom,
        range.upTo,
      ),
      bookingMarks: new Map(bookingMarks),
      lessonMarks: new Map(lessonMarks),
    });

    assert.deepEqual(app.past, {
      from: digest.past.from,
      to: digest.past.to,
      lessons: digest.past.lessons,
      incomeIls: digest.past.incomeIls,
      unpriced: digest.past.unpriced,
      cancellations: digest.past.cancellations,
    });
    assert.deepEqual(app.upcoming, {
      from: digest.upcoming.from,
      to: digest.upcoming.to,
      lessons: digest.upcoming.lessons,
      expectedIls: digest.upcoming.incomeIls,
      unpriced: digest.upcoming.unpriced,
    });
    // Hand count of the fixture.
    // Past: p1 150, p2 220, p3 unpriced, s-a Mon 14th cancelled, s-b Wed 16th 220 (ended, former student),
    //   s-c Thu 17th moved to Sun 20th 11:00 (upcoming). p4 cancelled, p5 rescheduled, p6 no-show.
    assert.deepEqual(
      { lessons: digest.past.lessons, income: digest.past.incomeIls, unpriced: digest.past.unpriced, cancelled: digest.past.cancellations },
      { lessons: 4, income: 590, unpriced: 1, cancelled: 2 },
    );
    // Upcoming: u1 220, u3 on a day off still counts (bookings are not days off) 150, s-a Mon 21st no-show,
    //   s-c moved lesson Sun 20th unpriced; s-b is a former student; s-c Thu 24th is a day off. u2 is waiting.
    assert.deepEqual(
      { lessons: digest.upcoming.lessons, income: digest.upcoming.incomeIls, unpriced: digest.upcoming.unpriced, pending: digest.upcoming.pending },
      { lessons: 3, income: 370, unpriced: 1, pending: 1 },
    );
  });
});
