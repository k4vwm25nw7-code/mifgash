/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildMessages,
  chunk,
  israelTime,
  pushSendingEnabled,
  reminderKind,
  recipientsFor,
  reminderText,
  selectDue,
  type FamilyMember,
  type ReminderBooking,
} from '../../supabase/functions/send-lesson-reminders/reminders.ts';

const NOW = new Date('2026-12-13T10:00:00Z');
const inHours = (h: number) => new Date(NOW.getTime() + h * 3600 * 1000).toISOString();
const booking = (id: string, startsAt: string): ReminderBooking => ({
  id,
  tutor_id: `t-${id}`,
  starts_at: startsAt,
  student_profile_id: `p-${id}`,
  family_id: `f-${id}`,
  student_name: 'דנה',
  tutor_name: 'יוסי',
});

describe('reminderKind', () => {
  it('picks the 23-25h and 0-2h windows, nothing else', () => {
    assert.equal(reminderKind(inHours(23), NOW), 'day');
    assert.equal(reminderKind(inHours(24.9), NOW), 'day');
    assert.equal(reminderKind(inHours(25), NOW), null);
    assert.equal(reminderKind(inHours(22.9), NOW), null);
    assert.equal(reminderKind(inHours(0), NOW), 'soon');
    assert.equal(reminderKind(inHours(1.9), NOW), 'soon');
    assert.equal(reminderKind(inHours(2), NOW), null);
    assert.equal(reminderKind(inHours(-0.5), NOW), null);
  });
});

describe('selectDue', () => {
  it('skips bookings outside the windows and reminders already sent', () => {
    const due = selectDue(
      [booking('a', inHours(24)), booking('b', inHours(1)), booking('c', inHours(10)), booking('d', inHours(1))],
      [{ booking_id: 'd', kind: 'soon' }, { booking_id: 'b', kind: 'day' }],
      NOW,
    );
    assert.deepEqual(
      due.map((d) => [d.booking.id, d.kind]),
      [['a', 'day'], ['b', 'soon']],
    );
  });
});

describe('Hebrew text in Israel time', () => {
  it('formats the start in Asia/Jerusalem across the winter and summer offsets', () => {
    assert.equal(israelTime('2026-12-14T15:30:00Z'), '17:30');
    assert.equal(israelTime('2026-07-01T15:30:00Z'), '18:30');
    assert.equal(israelTime('2026-12-14T22:15:00Z'), '00:15');
  });

  it('says tomorrow or today with the other person’s name', () => {
    assert.deepEqual(reminderText('day', '2026-12-14T15:30:00Z', 'יוסי'), {
      title: 'תזכורת: שיעור מחר',
      body: 'שיעור עם יוסי מחר בשעה 17:30',
    });
    assert.deepEqual(reminderText('soon', '2026-12-13T11:00:00Z', 'דנה'), {
      title: 'השיעור מתחיל בקרוב',
      body: 'שיעור עם דנה היום בשעה 13:00',
    });
  });
});

// Family f-a: two parents, child login c1 of profile p-a, sibling login c2 of
// p-b. Family f-x is someone else's.
const MEMBERS: FamilyMember[] = [
  { user_id: 'mom', family_id: 'f-a', role: 'parent', student_profile_id: null },
  { user_id: 'dad', family_id: 'f-a', role: 'parent', student_profile_id: null },
  { user_id: 'c1', family_id: 'f-a', role: 'child', student_profile_id: 'p-a' },
  { user_id: 'c2', family_id: 'f-a', role: 'child', student_profile_id: 'p-b' },
  { user_id: 'other', family_id: 'f-x', role: 'parent', student_profile_id: null },
];

describe('recipientsFor', () => {
  it('is the tutor, every parent of the family and the child logins of the profile, never a sibling', () => {
    const recipients = recipientsFor(booking('a', inHours(24)), MEMBERS);
    assert.deepEqual(
      recipients.map((r) => r.userId),
      ['t-a', 'mom', 'dad', 'c1'],
    );
  });

  it('is only the tutor when the family has no other members', () => {
    assert.deepEqual(recipientsFor(booking('a', inHours(24)), []).map((r) => r.userId), ['t-a']);
  });
});

describe('buildMessages', () => {
  it('sends to every token of every recipient with Hebrew text for that recipient', () => {
    const b = booking('a', '2026-12-14T15:30:00Z');
    const tokens = new Map([
      ['mom', ['ExponentPushToken[m1]', 'ExponentPushToken[m2]']],
      ['c1', ['ExponentPushToken[c1]']],
      ['c2', ['ExponentPushToken[c2]']],
      ['t-a', ['ExponentPushToken[t1]']],
    ]);
    const messages = buildMessages([{ booking: b, kind: 'day' }], MEMBERS, tokens);
    assert.deepEqual(
      messages.map((m) => [m.to, m.body]),
      [
        ['ExponentPushToken[t1]', 'שיעור עם דנה מחר בשעה 17:30'],
        ['ExponentPushToken[m1]', 'שיעור של דנה עם יוסי מחר בשעה 17:30'],
        ['ExponentPushToken[m2]', 'שיעור של דנה עם יוסי מחר בשעה 17:30'],
        ['ExponentPushToken[c1]', 'שיעור עם יוסי מחר בשעה 17:30'],
      ],
    );
    assert.deepEqual(messages[0].data, { booking_id: 'a', kind: 'day' });
  });

  it('drops the student part for an unnamed student', () => {
    const b = { ...booking('a', '2026-12-14T15:30:00Z'), student_name: 'תלמיד/ה' };
    const tokens = new Map([
      ['mom', ['ExponentPushToken[m1]']],
      ['t-a', ['ExponentPushToken[t1]']],
    ]);
    assert.deepEqual(
      buildMessages([{ booking: b, kind: 'day' }], MEMBERS, tokens).map((m) => [m.to, m.body]),
      [
        ['ExponentPushToken[t1]', 'שיעור מחר בשעה 17:30'],
        ['ExponentPushToken[m1]', 'שיעור עם יוסי מחר בשעה 17:30'],
      ],
    );
  });

  it('builds nothing for users without tokens', () => {
    assert.deepEqual(buildMessages([{ booking: booking('a', inHours(24)), kind: 'day' }], MEMBERS, new Map()), []);
  });
});

describe('pushSendingEnabled', () => {
  it('sends only when NOTIFY_PUSH_ENABLED is exactly true', () => {
    assert.equal(pushSendingEnabled(undefined), false);
    assert.equal(pushSendingEnabled(''), false);
    assert.equal(pushSendingEnabled('false'), false);
    assert.equal(pushSendingEnabled('TRUE'), false);
    assert.equal(pushSendingEnabled('true'), true);
  });
});

describe('chunk', () => {
  it('splits into chunks of at most 100', () => {
    const parts = chunk(Array.from({ length: 250 }, (_, i) => i));
    assert.deepEqual(parts.map((p) => p.length), [100, 100, 50]);
    assert.deepEqual(chunk([]), []);
  });
});
