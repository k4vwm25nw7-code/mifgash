/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import type { LessonEntry, LessonSeries } from '../../src/lib/domain.ts';
import { weeklySummary, weeklySummaryHint, type SummaryInput } from '../../src/lib/weeklySummary.ts';
import { WEEKLY_SUMMARY_URL } from '../../supabase/functions/send-tutor-notices/notices.ts';
import { weeklyDigestCandidate, weeklyDigestContent } from '../../supabase/functions/send-tutor-notices/proAutomations.ts';
import { whatsappVariables, type WhatsAppTemplateDef } from '../../supabase/functions/send-tutor-notices/whatsapp.ts';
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
