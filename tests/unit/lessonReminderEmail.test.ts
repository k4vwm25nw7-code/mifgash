/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildLessonReminderEmail,
  lessonReminderDayWord,
  LESSON_REMINDER_ENQUEUE_MS,
  PUBLIC_APP_BASE,
  shouldEnqueueLessonReminder,
  formatLessonLocationForEmail,
} from '../../supabase/functions/send-tutor-notices/notices.ts';

const RLM = '\u200F';
const MY_LESSONS = `${PUBLIC_APP_BASE}/my-bookings`;
const HOUR = 3600 * 1000;

// 2026-12-15 15:30 UTC is Tuesday 17:30 in Jerusalem (UTC+2 in winter).
const WINTER_START = '2026-12-15T15:30:00.000Z';
const WINTER_END = '2026-12-15T16:30:00.000Z';
// Same Israel calendar day, a few hours earlier (morning reminder for afternoon lesson).
const WINTER_NOW_SAME_DAY = '2026-12-15T07:00:00.000Z';
// Previous Israel calendar day (evening before the lesson).
const WINTER_NOW_EVE = '2026-12-14T20:00:00.000Z';

function assertRlmLines(text: string) {
  for (const line of text.split('\n')) {
    assert.equal(line.charCodeAt(0), 0x200f, `line missing RLM: ${JSON.stringify(line)}`);
  }
}

describe('shouldEnqueueLessonReminder', () => {
  const now = new Date('2026-06-01T10:00:00.000Z');
  const base = {
    status: 'confirmed',
    tutor_id: 't1',
    is_demo: false,
  };

  it('is true inside the 24h window', () => {
    const starts_at = new Date(now.getTime() + 20 * HOUR).toISOString();
    assert.equal(shouldEnqueueLessonReminder({ ...base, starts_at }, now), true);
  });

  it('is false when the lesson already started or is beyond 24h', () => {
    assert.equal(
      shouldEnqueueLessonReminder(
        { ...base, starts_at: new Date(now.getTime() - HOUR).toISOString() },
        now,
      ),
      false,
    );
    assert.equal(
      shouldEnqueueLessonReminder(
        { ...base, starts_at: new Date(now.getTime() + LESSON_REMINDER_ENQUEUE_MS + HOUR).toISOString() },
        now,
      ),
      false,
    );
  });

  it('skips non-confirmed, demo and missing tutor', () => {
    const starts_at = new Date(now.getTime() + 20 * HOUR).toISOString();
    assert.equal(shouldEnqueueLessonReminder({ ...base, starts_at, status: 'pending' }, now), false);
    assert.equal(shouldEnqueueLessonReminder({ ...base, starts_at, is_demo: true }, now), false);
    assert.equal(shouldEnqueueLessonReminder({ ...base, starts_at, tutor_id: null }, now), false);
  });
});

describe('lessonReminderDayWord', () => {
  it('uses היום and מחר by Israel calendar day', () => {
    assert.equal(lessonReminderDayWord(WINTER_START, new Date(WINTER_NOW_SAME_DAY)), 'היום');
    assert.equal(lessonReminderDayWord(WINTER_START, new Date(WINTER_NOW_EVE)), 'מחר');
  });
});

describe('formatLessonLocationForEmail', () => {
  it('describes online, in-person and combined modes', () => {
    assert.equal(
      formatLessonLocationForEmail({ online: true, in_person: false, regions: ['אונליין'] }),
      'אונליין',
    );
    assert.equal(
      formatLessonLocationForEmail({
        online: true,
        in_person: true,
        regions: ['תל אביב'],
        baseLocalityName: 'תל אביב',
      }),
      'אונליין או פרונטלי (תל אביב והסביבה), בתיאום עם בעל המקצוע',
    );
  });
});

describe('buildLessonReminderEmail', () => {
  it('מחר: subject, time range LTR isolate, location, my-lessons link, RTL', () => {
    const { subject, text, html } = buildLessonReminderEmail({
      tutorName: 'דנה',
      startsAt: WINTER_START,
      endsAt: WINTER_END,
      lessonName: 'מתמטיקה',
      studentName: 'יובל',
      locationLine: 'אונליין',
      myLessonsUrl: MY_LESSONS,
      now: new Date(WINTER_NOW_EVE),
    });
    assert.equal(subject, 'תזכורת: שיעור מחר עם דנה');
    assert.ok(text.includes('מחר יש לך שיעור עם דנה עבור יובל.'), text);
    assert.ok(text.includes('⁦17:30–18:30⁩'), text);
    assert.ok(text.includes('מיקום: אונליין'), text);
    assert.ok(text.includes(MY_LESSONS), text);
    assertRlmLines(text);
    assert.ok(!text.includes('תשלום'), text);
    assert.ok(!text.includes('תלמיד/ה'), text);
    assert.ok(html.includes('<bdi dir="ltr">17:30–18:30</bdi>'), html);
    assert.ok(html.includes('לשיעורים שלי'), html);
  });

  it('היום: subject and body use היום', () => {
    const { subject, text } = buildLessonReminderEmail({
      tutorName: 'דנה',
      startsAt: WINTER_START,
      endsAt: WINTER_END,
      lessonName: 'מתמטיקה',
      myLessonsUrl: MY_LESSONS,
      now: new Date(WINTER_NOW_SAME_DAY),
    });
    assert.equal(subject, 'תזכורת: שיעור היום עם דנה');
    assert.ok(text.includes('היום יש לך שיעור עם דנה.'), text);
  });
});