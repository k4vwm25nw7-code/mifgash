/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { jerusalemDay, zonedToUtc } from '../../src/lib/domain.ts';
import { formatDayLabel, formatTime, formatTimeRange } from '../../src/lib/format.ts';
import {
  contactPhone,
  lessonIsTomorrow,
  occurrenceActionDraft,
  reminderDraft,
  weeklySlot,
  whatsAppDraftLabel,
  whatsAppDraftMessage,
  whatsAppDraftUrl,
} from '../../src/lib/whatsappDraft.ts';

const WINTER_START = zonedToUtc('2026-01-15', 16 * 60);
const WINTER_END = zonedToUtc('2026-01-15', 17 * 60);
const SUMMER_START = zonedToUtc('2026-07-15', 16 * 60);
const SUMMER_END = zonedToUtc('2026-07-15', 17 * 60);

describe('Israel date and time in a draft', () => {
  it('formats a winter afternoon as 16:00 Israel, two hours ahead of UTC', () => {
    assert.equal(WINTER_START.toISOString(), '2026-01-15T14:00:00.000Z');
    assert.equal(jerusalemDay(WINTER_START), '2026-01-15');
    assert.equal(formatTime(WINTER_START), '16:00');
    assert.equal(formatTime(WINTER_END), '17:00');
    assert.equal(formatDayLabel('2026-01-15'), 'יום חמישי 15/1');
    assert.equal(formatTimeRange(WINTER_START, WINTER_END), '\u206616:00–17:00\u2069');
  });

  it('formats a summer afternoon as 16:00 Israel, three hours ahead of UTC', () => {
    assert.equal(SUMMER_START.toISOString(), '2026-07-15T13:00:00.000Z');
    assert.equal(jerusalemDay(SUMMER_START), '2026-07-15');
    assert.equal(formatTime(SUMMER_START), '16:00');
    assert.equal(formatTime(SUMMER_END), '17:00');
    assert.equal(formatDayLabel('2026-07-15'), 'יום רביעי 15/7');
  });

  it('treats the next Israel calendar day as tomorrow, including just after midnight', () => {
    const now = new Date('2026-01-14T21:30:00.000Z');
    assert.equal(jerusalemDay(now), '2026-01-14');
    assert.equal(lessonIsTomorrow('2026-01-14T21:45:00.000Z', now), false);
    assert.equal(lessonIsTomorrow('2026-01-14T22:15:00.000Z', now), true);
    assert.equal(jerusalemDay(new Date('2026-01-14T22:15:00.000Z')), '2026-01-15');
    assert.equal(lessonIsTomorrow(SUMMER_START.toISOString(), zonedToUtc('2026-07-14', 22 * 60)), true);
    assert.equal(lessonIsTomorrow(SUMMER_START.toISOString(), zonedToUtc('2026-07-15', 10 * 60)), false);
    assert.equal(lessonIsTomorrow(SUMMER_START.toISOString(), zonedToUtc('2026-07-13', 10 * 60)), false);
  });
});

describe('whatsAppDraftMessage', () => {
  const start = WINTER_START.toISOString();
  const end = WINTER_END.toISOString();
  const when = `${formatDayLabel('2026-01-15')} בשעות ${formatTimeRange(start, end)}`;

  it('writes a tomorrow reminder with the student, the date and the hours', () => {
    assert.equal(
      whatsAppDraftMessage({ kind: 'reminder', studentName: ' דנה ', start, end }),
      `שלום דנה, תזכורת: מחר, ${when}. נתראה!`,
    );
  });

  it('writes a cancellation and a move, and keeps the previous slot on a move', () => {
    assert.equal(
      whatsAppDraftMessage({ kind: 'cancel', studentName: 'דנה', start, end }),
      `שלום דנה, השיעור ב${when} מבוטל.`,
    );
    const previousStart = zonedToUtc('2026-01-14', 16 * 60).toISOString();
    const previousEnd = zonedToUtc('2026-01-14', 17 * 60).toISOString();
    const from = `${formatDayLabel('2026-01-14')} בשעות ${formatTimeRange(previousStart, previousEnd)}`;
    assert.equal(
      whatsAppDraftMessage({ kind: 'reschedule', studentName: 'דנה', start, end, previousStart, previousEnd }),
      `שלום דנה, השיעור עבר מ${from} ל${when}.`,
    );
    assert.equal(
      whatsAppDraftMessage({ kind: 'reschedule', studentName: 'דנה', start, end }),
      `שלום דנה, השיעור עבר ל${when}.`,
    );
  });

  it('drops a placeholder name and uses the summer clock in the sentence', () => {
    const summerStart = SUMMER_START.toISOString();
    const summerEnd = SUMMER_END.toISOString();
    const summerWhen = `${formatDayLabel('2026-07-15')} בשעות ${formatTimeRange(summerStart, summerEnd)}`;
    assert.equal(
      whatsAppDraftMessage({ kind: 'reminder', studentName: 'תלמיד/ה', start: summerStart, end: summerEnd }),
      `שלום, תזכורת: מחר, ${summerWhen}. נתראה!`,
    );
    assert.equal(
      whatsAppDraftMessage({ kind: 'cancel', studentName: 'ללא שם', start: summerStart, end: summerEnd }),
      `שלום, השיעור ב${summerWhen} מבוטל.`,
    );
  });

  it('has no slash gender form', () => {
    const text = whatsAppDraftMessage({ kind: 'reminder', studentName: 'נועה', start, end });
    assert.doesNotMatch(text, /תלמיד\/|מורה\/|\/ה/);
  });
});

describe('contact phone and link', () => {
  it('uses the student number only, and rejects anything else', () => {
    assert.equal(contactPhone({ phone: '+972501234567', parent_phone: '+972521234567' } as never), '+972501234567');
    assert.equal(contactPhone({ phone: null, parent_phone: '+972521234567' } as never), null);
    assert.equal(contactPhone({ phone: '+972501234567' }), '+972501234567');
    assert.equal(contactPhone({ phone: '0501234567' }), null);
    assert.equal(contactPhone(null), null);
  });

  it('builds a wa.me link on the web and a whatsapp:// link on native', () => {
    const text = 'שלום דנה & מחר';
    assert.equal(
      whatsAppDraftUrl('+972501234567', text, 'web'),
      `https://wa.me/972501234567?text=${encodeURIComponent(text)}`,
    );
    assert.equal(
      whatsAppDraftUrl('+972501234567', text, 'native'),
      `whatsapp://send?phone=972501234567&text=${encodeURIComponent(text)}`,
    );
  });

  it('names the copy action when there is no phone', () => {
    const draft = { kind: 'reminder' as const, studentName: 'דנה', start: WINTER_START.toISOString(), end: WINTER_END.toISOString() };
    assert.equal(whatsAppDraftLabel(draft, '+972501234567'), 'וואטסאפ תזכורת לדנה 16:00');
    assert.equal(whatsAppDraftLabel(draft, null), 'העתקת הודעה תזכורת לדנה 16:00');
    assert.equal(whatsAppDraftLabel({ ...draft, kind: 'cancel', studentName: '' }, null), 'העתקת הודעה ביטול לללא שם 16:00');
    assert.equal(whatsAppDraftLabel({ ...draft, kind: 'reschedule' }, '+972501234567'), 'וואטסאפ העברה לדנה 16:00');
  });
});

describe('which lessons offer a draft', () => {
  const now = zonedToUtc('2026-01-14', 18 * 60);
  const tomorrowStart = zonedToUtc('2026-01-15', 16 * 60).toISOString();
  const tomorrowEnd = zonedToUtc('2026-01-15', 17 * 60).toISOString();

  it('offers a reminder only for a lesson on the next Israel day', () => {
    const lesson = { studentName: 'דנה', start: tomorrowStart, end: tomorrowEnd, cancelled: false };
    assert.equal(reminderDraft(lesson, now)?.kind, 'reminder');
    assert.equal(reminderDraft({ ...lesson, cancelled: true }, now), null);
    assert.equal(
      reminderDraft({ ...lesson, start: zonedToUtc('2026-01-14', 19 * 60).toISOString() }, now),
      null,
    );
  });

  it('offers a cancel draft from today on, and a reschedule draft only while the new time is ahead', () => {
    const base = {
      studentName: 'דנה',
      start: tomorrowStart,
      end: tomorrowEnd,
      cancelled: false,
      moved: false,
    };
    assert.equal(occurrenceActionDraft(base, now), null);
    assert.equal(occurrenceActionDraft({ ...base, cancelled: true }, now)?.kind, 'cancel');
    assert.equal(
      occurrenceActionDraft(
        { ...base, cancelled: true, start: zonedToUtc('2026-01-13', 16 * 60).toISOString() },
        now,
      ),
      null,
    );
    const previous = weeklySlot('2026-01-14', 16 * 60, 60);
    const moved = occurrenceActionDraft(
      { ...base, moved: true, previousStart: previous.start, previousEnd: previous.end },
      now,
    );
    assert.equal(moved?.kind, 'reschedule');
    assert.equal(moved?.previousStart, previous.start);
    assert.equal(
      occurrenceActionDraft({ ...base, moved: true, end: zonedToUtc('2026-01-14', 17 * 60).toISOString() }, now),
      null,
    );
  });
});
