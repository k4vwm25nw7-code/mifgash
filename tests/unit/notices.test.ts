/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildCancelEmail,
  buildNewTutorAlertEmail,
  deliverable,
  escapeHtml,
} from '../../supabase/functions/send-tutor-notices/notices.ts';

// 2026-12-15 15:30 UTC is Tuesday 17:30 in Jerusalem (UTC+2 in winter).
const WINTER = '2026-12-15T15:30:00.000Z';
// 2026-07-01 06:00 UTC is 09:00 in Jerusalem (UTC+3 in summer).
const SUMMER = '2026-07-01T06:00:00.000Z';

describe('buildCancelEmail', () => {
  it('student_account_deleted: names the tutor, the lesson, the Israel date and the LTR-isolated time', () => {
    const { subject, text } = buildCancelEmail({
      tutorName: 'דנה',
      startsAt: WINTER,
      lessonName: 'שיעור פרטי',
      cancelReason: 'student_account_deleted',
    });
    assert.match(subject, /בוטל/);
    assert.ok(subject.includes('⁦17:30⁩'), subject);
    assert.ok(text.startsWith('שלום דנה,'), text);
    assert.ok(text.includes('"שיעור פרטי"'), text);
    assert.ok(text.includes('⁦17:30⁩'), text);
    assert.ok(text.includes('15'), text);
    assert.ok(text.includes('דצמבר'), text);
    assert.ok(text.includes('שלישי'), text);
    assert.match(text, /התלמיד\/ה מחק\/ה את החשבון/);
    assert.ok(!text.includes('יובל'), text);
  });

  it('student_cancelled: includes the student display name, lesson and Jerusalem date/time', () => {
    const { subject, text } = buildCancelEmail({
      tutorName: 'דנה',
      startsAt: WINTER,
      lessonName: 'שיעור פרטי',
      cancelReason: 'student_cancelled',
      studentName: 'יובל',
    });
    assert.match(subject, /בוטל/);
    assert.ok(subject.includes('⁦17:30⁩'), subject);
    assert.ok(text.includes('יובל'), text);
    assert.ok(text.includes('"שיעור פרטי"'), text);
    assert.ok(text.includes('⁦17:30⁩'), text);
    assert.ok(!text.includes('מחק/ה את החשבון'), text);
  });

  it('uses summer time in Jerusalem', () => {
    const { text } = buildCancelEmail({
      tutorName: 'דנה',
      startsAt: SUMMER,
      lessonName: '',
      cancelReason: 'student_account_deleted',
    });
    assert.ok(text.includes('⁦09:00⁩'), text);
    assert.ok(text.includes('יולי'), text);
  });

  it('works without a tutor or lesson name', () => {
    const { subject, text } = buildCancelEmail({
      tutorName: '',
      startsAt: WINTER,
      lessonName: '',
      cancelReason: 'student_account_deleted',
    });
    assert.ok(text.startsWith('שלום,'), text);
    assert.ok(!text.includes('""'), text);
    for (const part of [subject, text]) assert.ok(!part.includes('undefined'), part);
    const named = buildCancelEmail({
      tutorName: 'דנה',
      startsAt: WINTER,
      lessonName: 'גיטרה',
      cancelReason: 'student_cancelled',
      studentName: 'נועה',
    });
    assert.equal(Object.keys(named).sort().join(','), 'subject,text');
    assert.ok(named.text.includes('נועה'), named.text);
  });
});

describe('buildNewTutorAlertEmail', () => {
  it('builds Hebrew text, escaped HTML, profile and unsubscribe links', () => {
    const { subject, text, html } = buildNewTutorAlertEmail({
      tutorName: 'דנה <script>',
      tutorId: 't1',
      subjects: ['מתמטיקה', 'א&ב'],
      priceIls: 150,
      unsubscribeUrl: 'https://example.test/u?token=ab&c=1',
    });
    assert.match(subject, /מורה חדש/);
    assert.ok(text.includes('דנה <script>'));
    assert.ok(text.includes('החל מ-₪150 לשיעור'));
    assert.ok(html.includes('החל מ-₪150 לשיעור'));
    assert.ok(text.includes('k4vwm25nw7-code.github.io/mifgash/tutor?id=t1'));
    assert.ok(html.includes('dir="rtl"'));
    assert.ok(html.includes(escapeHtml('דנה <script>')));
    assert.ok(html.includes('example.test/u?token=ab&amp;c=1'));
    assert.ok(!html.includes('<script>'));
  });
});

describe('escapeHtml', () => {
  it('escapes markup characters', () => {
    assert.equal(escapeHtml(`a&b<"c>`), 'a&amp;b&lt;&quot;c&gt;');
  });
});

describe('deliverable', () => {
  it('accepts a real address', () => {
    assert.equal(deliverable('mifgash.support+notice@gmail.com'), true);
  });

  it('rejects empty, missing and example.com addresses', () => {
    for (const email of ['', '   ', null, undefined, 'no-at-sign', 'test-e2e-1@example.com', 'X@EXAMPLE.COM ']) {
      assert.equal(deliverable(email), false, String(email));
    }
  });
});