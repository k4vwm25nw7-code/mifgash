/// <reference types="node" />
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  buildPendingNudgeEmail,
  buildWeeklyDigestEmail,
  shouldEnqueuePendingNudge,
  weeklyDigestCandidate,
  weeklyDigestContent,
  weeklyDigestDue,
  type DigestBooking,
  type DigestSeries,
} from '../../supabase/functions/send-tutor-notices/proAutomations.ts';

const WEEK = '2026-12-20'; // Sunday

describe('pending request nudge selection', () => {
  const base = {
    status: 'pending',
    tutorId: 'tutor-1',
    isDemo: false,
    createdAt: '2026-12-15T10:00:00.000Z',
    startsAt: '2026-12-20T10:00:00.000Z',
  };

  it('queues once the decline is 24 hours away and not before the request existed', () => {
    const nudgeAt = new Date('2026-12-16T10:00:00.000Z');
    assert.equal(shouldEnqueuePendingNudge(base, nudgeAt), true);
    assert.equal(shouldEnqueuePendingNudge(base, new Date(nudgeAt.getTime() - 1000)), false);
    assert.equal(shouldEnqueuePendingNudge(base, new Date('2026-12-17T09:59:00.000Z')), true);
    assert.equal(shouldEnqueuePendingNudge(base, new Date('2026-12-17T10:00:00.000Z')), false);
  });

  it('uses the lesson start when that is sooner than 48 hours', () => {
    const row = { ...base, createdAt: '2026-12-15T10:00:00.000Z', startsAt: '2026-12-16T18:00:00.000Z' };
    assert.equal(shouldEnqueuePendingNudge(row, new Date('2026-12-15T18:00:00.000Z')), true);
    assert.equal(shouldEnqueuePendingNudge(row, new Date('2026-12-15T17:59:00.000Z')), false);
  });

  it('skips a request that will be declined in under 24 hours, demos, and anything not pending', () => {
    const soon = { ...base, createdAt: '2026-12-17T08:00:00.000Z', startsAt: '2026-12-17T20:00:00.000Z' };
    assert.equal(shouldEnqueuePendingNudge(soon, new Date('2026-12-17T08:00:00.000Z')), false);
    assert.equal(shouldEnqueuePendingNudge({ ...base, isDemo: true }, new Date('2026-12-16T12:00:00.000Z')), false);
    assert.equal(shouldEnqueuePendingNudge({ ...base, status: 'confirmed' }, new Date('2026-12-16T12:00:00.000Z')), false);
    assert.equal(shouldEnqueuePendingNudge({ ...base, tutorId: null }, new Date('2026-12-16T12:00:00.000Z')), false);
  });
});

describe('weekly digest selection', () => {
  it('is due on Sunday from 08:00 Israel, including the summer offset', () => {
    assert.equal(weeklyDigestDue(new Date('2026-12-20T05:59:00.000Z')), false);
    assert.equal(weeklyDigestDue(new Date('2026-12-20T06:00:00.000Z')), true);
    assert.equal(weeklyDigestDue(new Date('2026-12-20T21:30:00.000Z')), true);
    assert.equal(weeklyDigestDue(new Date('2026-12-20T22:00:00.000Z')), false);
    assert.equal(weeklyDigestDue(new Date('2026-12-17T06:00:00.000Z')), false);
    assert.equal(weeklyDigestDue(new Date('2026-07-05T04:59:00.000Z')), false);
    assert.equal(weeklyDigestDue(new Date('2026-07-05T05:00:00.000Z')), true);
  });

  it('keeps opted-out and demo pros out', () => {
    assert.equal(weeklyDigestCandidate(false, false), false);
    assert.equal(weeklyDigestCandidate(true, true), false);
    assert.equal(weeklyDigestCandidate(true, false), true);
  });
});

describe('weekly digest content', () => {
  const series: DigestSeries = {
    id: 'series-1',
    studentName: 'נועה',
    weekday: 1,
    startMin: 10 * 60,
    minutes: 60,
    firstDay: '2026-12-01',
    lastDay: null,
    active: true,
  };
  const booking: DigestBooking = {
    startsAt: '2026-12-20T07:00:00.000Z',
    endsAt: '2026-12-20T08:00:00.000Z',
    status: 'confirmed',
    studentName: 'תלמיד/ה',
    lessonName: 'אימון',
  };

  it('lists the lesson, hides the placeholder name, and splits open hours around it', () => {
    const content = weeklyDigestContent({
      weekStart: WEEK,
      rules: [{ weekday: 0, startMin: 8 * 60, endMin: 12 * 60 }],
      timeOff: [],
      bookings: [booking],
      series: [series],
      entries: [],
    });
    assert.equal(content.lessonCount, 2);
    assert.match(content.lessonLines[0], /09:00–10:00/);
    assert.match(content.lessonLines[0], /אימון/);
    assert.equal(content.lessonLines[0].includes('תלמיד/ה'), false);
    assert.match(content.lessonLines[1], /נועה/);
    assert.match(content.lessonLines[1], /שיעור קבוע/);
    assert.match(content.openLines[0], /08:00–09:00/);
    assert.match(content.openLines[0], /10:00–12:00/);
    assert.equal(content.requestLines.length, 0);
  });

  it('skips an opted-in duplicate concern by dropping cancelled series and inactive students', () => {
    const content = weeklyDigestContent({
      weekStart: WEEK,
      rules: [],
      timeOff: [],
      bookings: [],
      series: [{ ...series, active: false }, series],
      entries: [{ seriesId: series.id, occurrenceDay: '2026-12-21', cancelled: true, movedTo: null }],
    });
    assert.equal(content.lessonCount, 0);
  });

  it('names a waiting request and a day off', () => {
    const content = weeklyDigestContent({
      weekStart: WEEK,
      rules: [{ weekday: 0, startMin: 8 * 60, endMin: 12 * 60 }],
      timeOff: [{ firstDay: WEEK, lastDay: WEEK }],
      bookings: [{ ...booking, status: 'pending', studentName: 'יונתן' }],
      series: [],
      entries: [],
    });
    assert.equal(content.lessonCount, 0);
    assert.match(content.requestLines[0], /יונתן/);
    assert.match(content.openLines[0], /יום חופש/);
  });
});

describe('pro automation mail', () => {
  it('uses the pending-request subject and does not require a payment', () => {
    const mail = buildPendingNudgeEmail({
      tutorName: 'דנה',
      studentName: 'נועה',
      lessonName: 'אימון',
      startsAt: '2026-12-20T07:00:00.000Z',
      endsAt: '2026-12-20T08:00:00.000Z',
    });
    assert.equal(mail.subject, 'יש לך בקשה שמחכה לאישור');
    assert.match(mail.text, /נועה/);
    assert.match(mail.text, /אימון/);
    assert.equal(/[\u0590-\u05FF]\/[\u0590-\u05FF]/.test(mail.text), false);
    assert.equal(/bit|paybox|תשלום/i.test(mail.text), false);
    assert.match(mail.html, /ללוח הניהול/);
  });

  it('builds the weekly mail from lessons and open hours', () => {
    const mail = buildWeeklyDigestEmail({
      tutorName: 'דנה',
      weekStart: WEEK,
      rules: [{ weekday: 0, startMin: 8 * 60, endMin: 10 * 60 }],
      timeOff: [],
      bookings: [],
      series: [],
      entries: [],
      totals: {
        past: { from: '2026-12-13', to: '2026-12-19', lessons: 0, cancellations: 0, incomeIls: 0, unpriced: 0 },
        upcoming: { from: WEEK, to: '2026-12-26', lessons: 0, cancellations: 0, incomeIls: 0, unpriced: 0, pending: 0 },
      },
    });
    assert.equal(mail.subject, 'הסיכום השבועי שלך ב־Leenk');
    assert.match(mail.text, /לא היו שיעורים/);
    assert.match(mail.text, /אין שיעורים מתוכננים/);
    assert.match(mail.text, /שיעורים/);
    assert.match(mail.text, /אין שיעורים בשבוע הקרוב/);
    assert.match(mail.text, /08:00–10:00/);
    assert.match(mail.text, /אפשר לכבות את הסיכום השבועי בפרופיל/);
    assert.equal(mail.text.includes('תלמיד/ה'), false);
    assert.equal(mail.lessonCount, 0);
  });
});

describe('pro automation migration', () => {
  const dir = new URL('../../supabase/migrations/', import.meta.url);
  const name = readdirSync(dir).find((file) => file.endsWith('_pro_automations.sql'));
  if (!name) throw new Error('missing pro automations migration');
  const sql = readFileSync(new URL(name, dir), 'utf8');

  it('is additive: default off, no policy edits, no deletes, one row per request and week', () => {
    assert.match(sql, /weekly_digest_opt_in boolean not null default false/);
    assert.equal(/drop policy/i.test(sql), false);
    assert.equal(/delete from/i.test(sql), false);
    assert.equal((sql.match(/on conflict do nothing/g) ?? []).length, 2);
    assert.match(sql, /t\.is_demo is false/);
    assert.match(sql, /weekly_digest_opt_in/);
    assert.match(sql, /starts_at >= b\.created_at \+ interval '24 hours'/);
  });
});
