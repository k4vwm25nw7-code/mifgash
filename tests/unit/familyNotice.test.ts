/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildFamilyBookingEmail,
  deliverToEach,
  escapeHtml,
  familyRecipientIds,
  PUBLIC_APP_BASE,
} from '../../supabase/functions/send-tutor-notices/notices.ts';

const RLM = '\u200F';
const MY_LESSONS = `${PUBLIC_APP_BASE}/my-bookings`;

const WINTER = '2026-12-15T15:30:00.000Z';

function assertRlmLines(text: string) {
  for (const line of text.split('\n')) {
    assert.equal(line.charCodeAt(0), 0x200f, `line missing RLM: ${JSON.stringify(line)}`);
  }
}

function assertRtlTableInBody(html: string) {
  assert.ok(html.includes('dir="rtl"'), html);
  assert.ok(html.includes('text-align:right'), html);
  assert.ok(html.includes('<table role="presentation"'), html);
}

const base = {
  tutorName: 'דנה',
  startsAt: WINTER,
  lessonName: 'מתמטיקה',
  studentName: 'יובל',
  myLessonsUrl: MY_LESSONS,
};

describe('buildFamilyBookingEmail', () => {
  for (const [kind, subject] of [
    ['confirmed', 'השיעור אושר'],
    ['declined', 'הבקשה לשיעור לא אושרה'],
    ['tutor_cancelled', 'השיעור בוטל'],
  ] as const) {
    it(`${kind}: fixed subject, tutor, lesson, student, Jerusalem time, RTL and escaped HTML`, () => {
      const { subject: subj, text, html } = buildFamilyBookingEmail({ ...base, kind });
      assert.equal(subj, subject);
      assertRlmLines(text);
      assert.ok(text.includes('דנה'), text);
      assert.ok(text.includes('מתמטיקה'), text);
      assert.ok(text.includes('יובל'), text);
      assert.ok(text.includes('⁦17:30⁩'), text);
      assert.ok(text.includes('דצמבר'), text);
      assert.ok(text.includes(MY_LESSONS), text);
      assert.ok(!text.includes('/ה'), text);
      assertRtlTableInBody(html);
      assert.ok(html.includes('<bdi dir="ltr">17:30</bdi>'), html);
      assert.ok(html.includes(escapeHtml('דנה')), html);
      assert.ok(!html.includes('<script>'), html);
    });
  }

  it('declined and tutor_cancelled suggest booking another time', () => {
    for (const kind of ['declined', 'tutor_cancelled'] as const) {
      const { text, html } = buildFamilyBookingEmail({ ...base, kind });
      assert.ok(text.includes('לקבוע שיעור במועד אחר'), text);
      assert.ok(html.includes('לקבוע שיעור במועד אחר'), html);
    }
    const confirmed = buildFamilyBookingEmail({ ...base, kind: 'confirmed' });
    assert.ok(!confirmed.text.includes('לקבוע שיעור במועד אחר'), confirmed.text);
  });

  it('declined: appends the tutor\'s reason after the lesson time, escaped, only when given', () => {
    const { text, html } = buildFamilyBookingEmail({ ...base, kind: 'declined', declineReason: '  אין לי זמן <b>השבוע</b> ' });
    assertRlmLines(text);
    const lines = text.split('\n').map((line) => line.replace(RLM, ''));
    const at = lines.indexOf('סיבת הדחייה: אין לי זמן <b>השבוע</b>');
    assert.ok(at > 0, text);
    assert.ok(lines[at - 1].includes('⁦17:30⁩'), text);
    assert.ok(html.includes(`סיבת הדחייה: ${escapeHtml('אין לי זמן <b>השבוע</b>')}`), html);
    assert.ok(!html.includes('<b>השבוע'), html);
    for (const declineReason of [undefined, null, '   ']) {
      const plain = buildFamilyBookingEmail({ ...base, kind: 'declined', declineReason });
      assert.ok(!plain.text.includes('סיבת הדחייה'), plain.text);
      assert.ok(!plain.html.includes('סיבת הדחייה'), plain.html);
    }
    const confirmed = buildFamilyBookingEmail({ ...base, kind: 'confirmed', declineReason: 'לא רלוונטי' });
    assert.ok(!confirmed.text.includes('סיבת הדחייה'), confirmed.text);
  });

  it('auto_declined: subject, tutor no-answer copy, auto-close and another time or tutor', () => {
    const { subject, text, html } = buildFamilyBookingEmail({ ...base, kind: 'auto_declined' });
    assert.equal(subject, 'בקשת השיעור לא אושרה בזמן');
    assertRlmLines(text);
    assert.ok(text.includes('דנה לא ענה בזמן'), text);
    assert.ok(text.includes('נסגרה אוטומטית'), text);
    assert.ok(text.includes('לקבוע שיעור במועד אחר או לחפש בעל מקצוע אחר ב־Comen'), text);
    assert.ok(text.includes(MY_LESSONS), text);
    assert.ok(!text.includes('/ה'), text);
    assert.ok(!text.includes('תשלום'), text);
    assertRtlTableInBody(html);
    assert.ok(html.includes('לא ענה בזמן'), html);
    assert.ok(html.includes('נסגרה אוטומטית'), html);
  });

  it('tutor_rescheduled: subject, old and new times, RTL and escaped', () => {
    const endsAt = '2026-12-15T16:30:00.000Z';
    const newStartsAt = '2026-12-16T13:30:00.000Z';
    const newEndsAt = '2026-12-16T14:30:00.000Z';
    const { subject, text, html } = buildFamilyBookingEmail({
      ...base,
      kind: 'tutor_rescheduled',
      endsAt,
      newStartsAt,
      newEndsAt,
    });
    assert.equal(subject, 'השיעור הועבר');
    assertRlmLines(text);
    assert.ok(text.includes('דנה'), text);
    assert.ok(text.includes('מתמטיקה'), text);
    assert.ok(text.includes('יובל'), text);
    assert.ok(text.includes('⁦17:30–18:30⁩'), text);
    assert.ok(text.includes('⁦15:30–16:30⁩'), text);
    assert.ok(text.includes('המועד הקודם:'), text);
    assert.ok(text.includes('המועד החדש:'), text);
    assert.ok(!text.includes('/ה'), text);
    assert.ok(html.includes('המועד הקודם:'), html);
    assert.ok(html.includes('המועד החדש:'), html);
    assertRtlTableInBody(html);
    assert.ok(html.includes('<bdi dir="ltr">17:30–18:30</bdi>'), html);
    assert.ok(!html.includes('<script>'), html);
  });

  it('tutor_account_deleted: subject, uses המורה without a tutor name, suggests another tutor', () => {
    const { subject, text, html } = buildFamilyBookingEmail({
      ...base,
      kind: 'tutor_account_deleted',
      tutorName: '',
    });
    assert.equal(subject, 'השיעור בוטל');
    assert.ok(text.includes('בעל המקצוע'), text);
    assert.ok(text.includes('החשבון של בעל המקצוע נמחק'), text);
    assert.ok(text.includes('לחפש ב־Comen בעל מקצוע אחר ולקבוע שיעור חדש'), text);
    assert.ok(!text.includes('לקבוע שיעור במועד אחר'), text);
    assert.ok(!text.includes('/ה'), text);
    assertRtlTableInBody(html);
    assert.ok(html.includes('החשבון של בעל המקצוע נמחק'), html);
    assert.ok(html.includes('לחפש ב־Comen בעל מקצוע אחר ולקבוע שיעור חדש'), html);
    assert.ok(!html.includes('לקבוע שיעור במועד אחר'), html);
  });

  it('escapes "<" in user-provided strings', () => {
    const { html } = buildFamilyBookingEmail({
      ...base,
      kind: 'confirmed',
      tutorName: 'דנה <b>',
      lessonName: 'א<ג>',
      studentName: 'יובל',
    });
    assert.ok(html.includes(escapeHtml('דנה <b>')));
    assert.ok(html.includes(escapeHtml('א<ג>')));
    assert.ok(!html.includes('<b>'), html);
  });
});

describe('familyRecipientIds', () => {
  const members = [
    { user_id: 'p1', role: 'parent', student_profile_id: null },
    { user_id: 'p2', role: 'parent', student_profile_id: null },
    { user_id: 'c1', role: 'child', student_profile_id: 'sp-a' },
    { user_id: 'c2', role: 'child', student_profile_id: 'sp-b' },
  ];

  it('returns every parent and the child linked to the profile', () => {
    const ids = familyRecipientIds(members, 'sp-a').sort();
    assert.deepEqual(ids, ['c1', 'p1', 'p2']);
  });

  it('deduplicates when the same user_id appears twice', () => {
    const dup = [...members, { user_id: 'p1', role: 'parent', student_profile_id: null }];
    assert.equal(familyRecipientIds(dup, 'sp-a').length, 3);
  });

  it('omits children linked to a different profile', () => {
    assert.deepEqual(familyRecipientIds(members, 'sp-b').sort(), ['c2', 'p1', 'p2']);
    assert.deepEqual(familyRecipientIds(members, 'sp-missing').sort(), ['p1', 'p2']);
  });
});
describe('deliverToEach', () => {
  const people = [{ id: 'p1' }, { id: 'p2' }, { id: 'c1' }];

  it('keeps going after a failure and records who already got the notice', async () => {
    const calls: string[] = [];
    const result = await deliverToEach(people, [], async (person) => {
      calls.push(person.id);
      return person.id === 'p2' ? 'fail' : 'sent';
    });
    assert.deepEqual(calls, ['p1', 'p2', 'c1']);
    assert.deepEqual(result, { done: ['p1', 'c1'], failed: true, anySent: true });
  });

  it('does not send again to recipients done on an earlier run', async () => {
    const calls: string[] = [];
    const result = await deliverToEach(people, ['p1', 'c1'], async (person) => {
      calls.push(person.id);
      return 'sent';
    });
    assert.deepEqual(calls, ['p2']);
    assert.deepEqual(result, { done: ['p1', 'c1', 'p2'], failed: false, anySent: true });
  });

  it('counts a skipped recipient as done, without a send', async () => {
    const result = await deliverToEach(people, [], async (person) => (person.id === 'c1' ? 'skip' : 'sent'));
    assert.deepEqual(result, { done: ['p1', 'p2', 'c1'], failed: false, anySent: true });
    const none = await deliverToEach([{ id: 'x' }], [], async () => 'skip');
    assert.deepEqual(none, { done: ['x'], failed: false, anySent: false });
  });
});
