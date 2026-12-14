/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildNewBookingEmail,
  escapeHtml,
  PUBLIC_APP_BASE,
} from '../../supabase/functions/send-tutor-notices/notices.ts';

const RLM = '\u200F';
const DASHBOARD = `${PUBLIC_APP_BASE}/dashboard`;

// 2026-12-15 15:30 UTC is Tuesday 17:30 in Jerusalem (UTC+2 in winter).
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

describe('buildNewBookingEmail', () => {
  it('pending: subject, student, lesson, Jerusalem time, dashboard link, rtl html, escapes "<"', () => {
    const { subject, text, html } = buildNewBookingEmail({
      tutorName: 'דנה',
      startsAt: WINTER,
      lessonName: 'מתמטיקה',
      studentName: 'יובל <test>',
      confirmed: false,
      dashboardUrl: DASHBOARD,
    });
    assert.equal(subject, 'בקשה חדשה לשיעור');
    assertRlmLines(text);
    assert.ok(text.includes('יובל <test>'), text);
    assert.ok(text.includes('מתמטיקה'), text);
    assert.ok(text.includes('⁦17:30⁩'), text);
    assert.ok(text.includes(DASHBOARD), text);
    assert.ok(text.includes('לאישור') || text.includes('לאשר'), text);
    assert.ok(!text.includes('/ה'), text);
    assertRtlTableInBody(html);
    assert.ok(html.includes('<bdi dir="ltr">17:30</bdi>'), html);
    assert.ok(html.includes(escapeHtml('יובל <test>')), html);
    assert.ok(!html.includes('<test>'), html);
    assert.ok(html.includes(escapeHtml(DASHBOARD)), html);
  });

  it('anonymous default student name adds no "/ה" in subject, text or html', () => {
    const { subject, text, html } = buildNewBookingEmail({
      tutorName: 'דנה',
      startsAt: WINTER,
      lessonName: 'מתמטיקה',
      studentName: 'תלמיד/ה',
      confirmed: false,
      dashboardUrl: DASHBOARD,
    });
    assert.equal(subject, 'בקשה חדשה לשיעור');
    assert.ok(!text.includes('/ה'), text);
    assert.ok(!html.includes('/ה'), html);
    assert.ok(text.includes('התקבלה בקשה חדשה לשיעור.'), text);
    assert.ok(!text.includes('תלמיד'), text);
  });

  it('confirmed: different subject and no pending-only approval copy', () => {
    const { subject, text, html } = buildNewBookingEmail({
      tutorName: 'דנה',
      startsAt: WINTER,
      lessonName: 'גיטרה',
      studentName: 'נועה',
      confirmed: true,
      dashboardUrl: DASHBOARD,
    });
    assert.equal(subject, 'שיעור חדש נקבע');
    assertRlmLines(text);
    assert.ok(text.includes('נועה'), text);
    assert.ok(text.includes('גיטרה'), text);
    assert.ok(!text.includes('/ה'), text);
    assertRtlTableInBody(html);
  });
});