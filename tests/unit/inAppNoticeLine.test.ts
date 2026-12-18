/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { compactNoticeLine } from '../../src/lib/inAppNoticeLine.ts';
import {
  buildCancelEmail,
  buildFamilyBookingEmail,
  buildLessonReminderEmail,
  buildNewBookingEmail,
  PUBLIC_APP_BASE,
} from '../../supabase/functions/send-tutor-notices/notices.ts';
import { inAppNoticeFields } from '../../supabase/functions/send-tutor-notices/whatsapp.ts';

const WINTER = '2026-12-15T15:30:00.000Z';
const MY_LESSONS = `${PUBLIC_APP_BASE}/my-bookings`;

const dateFormat = new Intl.DateTimeFormat('he-IL', {
  timeZone: 'Asia/Jerusalem',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const day = dateFormat.format(new Date(WINTER));
const nextDay = dateFormat.format(new Date('2026-12-16T13:30:00.000Z'));

function lineFrom(mail: { subject: string; text: string }): string {
  const stored = inAppNoticeFields(mail.subject, mail.text);
  return compactNoticeLine(stored.body, stored.title);
}

const family = {
  tutorName: 'דנה',
  startsAt: WINTER,
  lessonName: 'מתמטיקה',
  studentName: 'יובל',
  myLessonsUrl: MY_LESSONS,
};

describe('compactNoticeLine', () => {
  it('turns a stored declined email into the point plus lesson, day and time', () => {
    const mail = buildFamilyBookingEmail({ ...family, kind: 'declined', declineReason: 'אין לי זמן השבוע' });
    const stored = inAppNoticeFields(mail.subject, mail.text);
    const line = compactNoticeLine(stored.body, stored.title);
    assert.equal(line, `הבקשה לשיעור לא אושרה · מתמטיקה · ${day} · 17:30`);
    assert.equal(compactNoticeLine(mail.text), line);
    for (const hidden of ['שלום', 'Comen', 'לצפייה בשיעורים', 'אפשר לנסות', 'עם דנה', 'עבור יובל', 'סיבת הדחייה']) {
      assert.equal(line.includes(hidden), false, hidden);
    }
  });

  it('uses the short point for an approved lesson and keeps the lesson time', () => {
    const line = lineFrom(buildFamilyBookingEmail({ ...family, kind: 'confirmed' }));
    assert.equal(line, `השיעור אושר · מתמטיקה · ${day} · 17:30`);
  });

  it('keeps the new time when a lesson was moved', () => {
    const line = lineFrom(
      buildFamilyBookingEmail({
        ...family,
        kind: 'tutor_rescheduled',
        endsAt: '2026-12-15T16:30:00.000Z',
        newStartsAt: '2026-12-16T13:30:00.000Z',
        newEndsAt: '2026-12-16T14:30:00.000Z',
      }),
    );
    assert.equal(line, `השיעור הועבר · מתמטיקה · ${nextDay} · 15:30–16:30`);
    assert.equal(line.includes('17:30'), false);
    assert.equal(line.includes(day), false);
  });

  it('does not repeat a day and time already in the subject', () => {
    const line = lineFrom(
      buildCancelEmail({
        tutorName: 'דנה',
        startsAt: WINTER,
        lessonName: 'מתמטיקה',
        cancelReason: 'student_cancelled',
        studentName: 'יובל',
      }),
    );
    assert.equal(line, `שיעור בוטל: ${day} בשעה 17:30 · מתמטיקה`);
    assert.equal(line.includes('השעה פנויה'), false);
  });

  it('adds the lesson time to a reminder without the greeting or the bookings link', () => {
    const line = lineFrom(
      buildLessonReminderEmail({
        tutorName: 'דנה',
        startsAt: WINTER,
        endsAt: '2026-12-15T16:30:00.000Z',
        lessonName: 'מתמטיקה',
        studentName: 'יובל',
        myLessonsUrl: MY_LESSONS,
        now: new Date('2026-12-14T10:00:00.000Z'),
      }),
    );
    assert.equal(line, `תזכורת: שיעור מחר עם דנה · מתמטיקה · ${day} · 17:30–18:30`);
    assert.equal(line.includes('לצפייה'), false);
    assert.equal(line.includes('שלום'), false);
  });

  it('keeps a new-request subject and the requested slot', () => {
    const line = lineFrom(
      buildNewBookingEmail({
        tutorName: 'דנה',
        startsAt: WINTER,
        lessonName: 'אנגלית',
        studentName: 'יובל',
        confirmed: false,
        dashboardUrl: `${PUBLIC_APP_BASE}/dashboard`,
      }),
    );
    assert.equal(line, `בקשה חדשה לשיעור · אנגלית · ${day} · 17:30`);
    assert.equal(line.includes('ללוח הניהול'), false);
  });

  it('falls back to the title when the body has no lesson time', () => {
    assert.equal(compactNoticeLine('שלום,\n\nComen', 'הפרופיל שלך ב־Comen אושר'), 'הפרופיל שלך ב־Comen אושר');
    assert.equal(compactNoticeLine('', ''), 'עדכון');
  });
});
