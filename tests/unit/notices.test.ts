/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildCancelEmail,
  buildNewTutorAlertEmail,
  alertDelivery,
  applyClaimResult,
  approvalEmailAction,
  buildTutorApprovedEmail,
  buildTutorRejectedEmail,
  deliverable,
  escapeHtml,
  PUBLIC_APP_BASE,
} from '../../supabase/functions/send-tutor-notices/notices.ts';

const RLM = '\u200F';

function assertRlmLines(text: string) {
  for (const line of text.split('\n')) {
    assert.equal(line.charCodeAt(0), 0x200f, `line missing RLM: ${JSON.stringify(line)}`);
  }
}

function assertRtlTableInBody(html: string) {
  assert.ok(html.includes('dir="rtl"'), html);
  assert.ok(html.includes('text-align:right'), html);
  assert.ok(html.includes('<table role="presentation"'), html);
  const bodyIdx = html.indexOf('<body');
  const tableIdx = html.indexOf('<table role="presentation"');
  assert.ok(bodyIdx >= 0 && tableIdx > bodyIdx, 'presentation table expected inside body');
}

// 2026-12-15 15:30 UTC is Tuesday 17:30 in Jerusalem (UTC+2 in winter).
const WINTER = '2026-12-15T15:30:00.000Z';
// 2026-07-01 06:00 UTC is 09:00 in Jerusalem (UTC+3 in summer).
const SUMMER = '2026-07-01T06:00:00.000Z';

describe('buildCancelEmail', () => {
  it('student_account_deleted: names the tutor, the lesson, the Israel date and the LTR-isolated time', () => {
    const { subject, text, html } = buildCancelEmail({
      tutorName: 'דנה',
      startsAt: WINTER,
      lessonName: 'שיעור פרטי',
      cancelReason: 'student_account_deleted',
    });
    assert.match(subject, /בוטל/);
    assert.ok(subject.includes('⁦17:30⁩'), subject);
    assertRlmLines(text);
    assert.ok(text.startsWith(`${RLM}שלום דנה,`), text);
    assert.ok(text.includes('"שיעור פרטי"'), text);
    assert.ok(text.includes('⁦17:30⁩'), text);
    assert.ok(text.includes('15'), text);
    assert.ok(text.includes('דצמבר'), text);
    assert.ok(text.includes('שלישי'), text);
    assert.match(text, /בוטל, כי החשבון שהזמין אותו נמחק מ־Comen\./);
    assert.match(html, /בוטל, כי החשבון שהזמין אותו נמחק מ־Comen\./);
    assert.ok(!text.includes('יובל'), text);
    assertRtlTableInBody(html);
    assert.ok(html.includes('<bdi dir="ltr">17:30</bdi>'), html);
  });

  it('tutor_cancelled: admin cancel uses a fixed subject, lesson time and dashboard link', () => {
    const dashboardUrl = `${PUBLIC_APP_BASE}/dashboard`;
    const { subject, text, html } = buildCancelEmail({
      tutorName: 'דנה',
      startsAt: WINTER,
      lessonName: 'שיעור פרטי',
      cancelReason: 'tutor_cancelled',
      dashboardUrl,
    });
    assert.equal(subject, 'שיעור בוטל על ידי הנהלת Comen');
    assertRlmLines(text);
    assert.ok(text.includes('"שיעור פרטי"'), text);
    assert.ok(text.includes('⁦17:30⁩'), text);
    assert.ok(text.includes('בוטל על ידי הנהלת Comen.'), text);
    assert.ok(text.includes(dashboardUrl), text);
    assert.ok(text.includes('ללוח הניהול:'), text);
    assert.ok(!text.includes('תשלום'), text);
    assert.ok(!text.includes('תלמיד/ה'), text);
    assertRtlTableInBody(html);
    assert.ok(html.includes(escapeHtml(dashboardUrl)), html);
    assert.ok(html.includes('ללוח הניהול</a>'), html);
  });

  it('student_cancelled: includes the student display name, lesson and Jerusalem date/time', () => {
    const { subject, text, html } = buildCancelEmail({
      tutorName: 'דנה',
      startsAt: WINTER,
      lessonName: 'שיעור פרטי',
      cancelReason: 'student_cancelled',
      studentName: 'יובל',
    });
    assert.match(subject, /בוטל/);
    assert.ok(subject.includes('⁦17:30⁩'), subject);
    assertRlmLines(text);
    assert.ok(text.includes('בוטל על ידי יובל.'), text);
    assert.ok(html.includes('בוטל על ידי יובל.'), html);
    assert.ok(text.includes('"שיעור פרטי"'), text);
    assert.ok(text.includes('⁦17:30⁩'), text);
    assert.ok(!text.includes('נמחק מ־Comen'), text);
    assertRtlTableInBody(html);
  });

  it('uses summer time in Jerusalem', () => {
    const { text } = buildCancelEmail({
      tutorName: 'דנה',
      startsAt: SUMMER,
      lessonName: '',
      cancelReason: 'student_account_deleted',
    });
    assertRlmLines(text);
    assert.ok(text.includes('⁦09:00⁩'), text);
    assert.ok(text.includes('יולי'), text);
  });

  it('works without a tutor or lesson name', () => {
    const { subject, text, html } = buildCancelEmail({
      tutorName: '',
      startsAt: WINTER,
      lessonName: '',
      cancelReason: 'student_account_deleted',
    });
    assertRlmLines(text);
    assert.ok(text.startsWith(`${RLM}שלום,`), text);
    assert.ok(!text.includes('""'), text);
    const unnamed = buildCancelEmail({
      tutorName: 'דנה',
      startsAt: WINTER,
      lessonName: '',
      cancelReason: 'student_cancelled',
      studentName: 'תלמיד/ה',
    });
    assert.ok(unnamed.text.includes('בוטל בבקשה מצד מי שהזמין.'), unnamed.text);
    assert.ok(unnamed.html.includes('בוטל בבקשה מצד מי שהזמין.'), unnamed.html);
    assert.ok(!unnamed.text.includes('ללא שם') && !unnamed.text.includes('תלמיד/ה'), unnamed.text);
    for (const part of [subject, text]) assert.ok(!part.includes('undefined'), part);
    const named = buildCancelEmail({
      tutorName: 'דנה',
      startsAt: WINTER,
      lessonName: 'גיטרה',
      cancelReason: 'student_cancelled',
      studentName: 'נועה',
    });
    assert.equal(Object.keys(named).sort().join(','), 'html,subject,text');
    assertRlmLines(named.text);
    assert.ok(named.text.includes('נועה'), named.text);
    assertRtlTableInBody(named.html);
    assertRtlTableInBody(html);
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
    assert.equal(subject, 'פרופיל בעל מקצוע חדש ב־Comen: דנה <script>');
    assertRlmLines(text);
    assert.ok(text.includes('פרופיל בעל מקצוע חדש שמתאים לסינון ששמרת: דנה <script> (מתמטיקה, א&ב).'), text);
    assert.ok(text.includes('החל מ-₪150 לשיעור'));
    assert.ok(html.includes('החל מ-<bdi dir="ltr">₪150</bdi> לשיעור'));
    assert.ok(text.includes('mifgash-il.pages.dev/tutor?id=t1'));
    assertRtlTableInBody(html);
    assert.ok(html.includes(escapeHtml('דנה <script>')));
    assert.ok(html.includes('example.test/u?token=ab&amp;c=1'));
    assert.ok(!html.includes('<script>'));
  });

  it('says ללא תשלום when every service is free (price 0)', () => {
    const { text, html } = buildNewTutorAlertEmail({
      tutorName: 'דנה',
      tutorId: 't1',
      subjects: ['מתמטיקה'],
      priceIls: 0,
      unsubscribeUrl: 'https://example.test/u',
    });
    assert.ok(text.includes('ללא תשלום'), text);
    assert.ok(html.includes('ללא תשלום'), html);
    assert.ok(!text.includes('₪'), text);
    assert.ok(!html.includes('₪'), html);
    assert.ok(!text.includes('החל מ-'), text);
  });

  it('uses the lowest paid price when some services are free', () => {
    const { text, html } = buildNewTutorAlertEmail({
      tutorName: 'דנה',
      tutorId: 't1',
      subjects: ['מתמטיקה'],
      priceIls: 80,
      unsubscribeUrl: 'https://example.test/u',
    });
    assert.ok(text.includes('החל מ-₪80 לשיעור'), text);
    assert.ok(html.includes('החל מ-<bdi dir="ltr">₪80</bdi> לשיעור'), html);
    assert.ok(!text.includes('ללא תשלום'), text);
    assert.ok(!html.includes('ללא תשלום'), html);
    assert.ok(!text.includes('₪0'), text);
    assert.ok(!html.includes('₪0'), html);
  });

  it('drops the name part when the tutor has no name', () => {
    const { subject, text, html } = buildNewTutorAlertEmail({
      tutorName: ' ',
      tutorId: 't1',
      subjects: ['מתמטיקה'],
      priceIls: 150,
      unsubscribeUrl: 'https://example.test/u',
    });
    assert.equal(subject, 'פרופיל בעל מקצוע חדש ב־Comen');
    assert.ok(text.includes('פרופיל בעל מקצוע חדש שמתאים לסינון ששמרת (מתמטיקה).'), text);
    assert.ok(html.includes('פרופיל בעל מקצוע חדש שמתאים לסינון ששמרת (מתמטיקה).'), html);
  });

  it('adds a gender line only when gender is women or men', () => {
    const base = {
      tutorName: 'דנה',
      tutorId: 't1',
      subjects: ['יוגה'],
      priceIls: 120,
      unsubscribeUrl: 'https://example.test/u',
    };
    const women = buildNewTutorAlertEmail({ ...base, gender: 'women' });
    assert.equal(women.subject, 'פרופיל בעל מקצוע חדש ב־Comen: דנה');
    assertRlmLines(women.text);
    assert.ok(women.text.includes('מגדר: אישה'), women.text);
    assert.ok(women.html.includes('מגדר: אישה'), women.html);
    assert.ok(!women.text.includes('מגדר: גבר'), women.text);
    assert.doesNotMatch(women.text, /מורה\/ה/);
    assert.doesNotMatch(women.html, /מורה\/ה/);
    const men = buildNewTutorAlertEmail({ ...base, gender: 'men' });
    assert.ok(men.text.includes('מגדר: גבר'), men.text);
    assert.ok(men.html.includes('מגדר: גבר'), men.html);
    assert.ok(!men.text.includes('מגדר: אישה'), men.text);
    for (const gender of [null, undefined, 'other'] as const) {
      const { text, html } = buildNewTutorAlertEmail({ ...base, gender });
      assert.ok(!text.includes('מגדר'), text);
      assert.ok(!html.includes('מגדר'), html);
    }
  });
});

describe('escapeHtml', () => {
  it('escapes markup characters', () => {
    assert.equal(escapeHtml(`a&b<"c>`), 'a&amp;b&lt;&quot;c&gt;');
  });
});

describe('buildTutorRejectedEmail', () => {
  it('uses the fixed subject, optional reason, resubmit line and home URL', () => {
    const { subject, text, html } = buildTutorRejectedEmail({
      tutorName: 'יואב',
      reason: 'חסר פירוט על ניסיון',
    });
    assert.equal(subject, 'הפרופיל שלך ב־Comen לא אושר');
    assertRlmLines(text);
    assert.ok(text.includes('סיבה: חסר פירוט על ניסיון'), text);
    assert.ok(text.includes('לערוך את הפרופיל ולשלוח אותו שוב לבדיקה'), text);
    assert.ok(text.includes(`לכניסה ל־Comen: ${PUBLIC_APP_BASE}/`), text);
    assert.ok(!text.includes('תשלום'), text);
    assertRtlTableInBody(html);
    assert.ok(html.includes(escapeHtml('חסר פירוט על ניסיון')), html);
  });

  it('omits the reason line when empty', () => {
    const { text } = buildTutorRejectedEmail({ tutorName: '  ', reason: '   ' });
    assert.ok(!text.includes('סיבה:'), text);
    assert.ok(text.includes('לערוך את הפרופיל'), text);
  });
});

describe('buildTutorApprovedEmail', () => {
  it('uses the fixed subject, RTL lines, home URL and escaped HTML', () => {
    const { subject, text, html } = buildTutorApprovedEmail({ tutorName: 'דנה <b>', listed: true });
    assert.equal(subject, 'הפרופיל שלך ב־Comen אושר');
    assertRlmLines(text);
    assert.ok(text.startsWith(`${RLM}שלום דנה <b>,`), text);
    assert.ok(text.includes('אושר ומופיע בחיפוש'), text);
    assert.ok(!text.includes('שעות פעילות'), text);
    assert.ok(text.includes(`לכניסה ל־Comen: ${PUBLIC_APP_BASE}/`), text);
    assert.ok(!text.includes('תשלום') && !text.includes('PayBox'), text);
    assert.ok(!text.includes('מורה/ה') && !text.includes('תלמידים ותלמידות'), text);
    assertRtlTableInBody(html);
    assert.ok(html.includes(`${escapeHtml(PUBLIC_APP_BASE)}/`), html);
    assert.ok(html.includes(escapeHtml('דנה <b>')), html);
    assert.ok(!html.includes('<b>'), html);
  });

  it('does not claim the profile is in search before it is listable', () => {
    const { text, html } = buildTutorApprovedEmail({ tutorName: 'דנה', listed: false });
    assert.ok(text.includes('אחרי שיוגדרו שעות פעילות וסוג מפגש'), text);
    assert.ok(!text.includes('מופיע בחיפוש'), text);
    assert.ok(html.includes('שעות פעילות'), html);
  });

  it('works without a tutor name', () => {
    const { text, html } = buildTutorApprovedEmail({ tutorName: '  ', listed: true });
    assert.ok(text.startsWith(`${RLM}שלום,`), text);
    assert.ok(html.includes('שלום,'), html);
  });
});

describe('approval and alert send plans', () => {
  it('sends the approval mail only while the profile is still approved', () => {
    assert.equal(approvalEmailAction('approved'), 'send');
    assert.equal(approvalEmailAction('pending'), 'skip');
    assert.equal(approvalEmailAction('rejected'), 'skip');
    assert.equal(approvalEmailAction(null), 'skip');
  });

  it('holds subscriber mail until the profile is listable and drops it after unlist', () => {
    assert.equal(alertDelivery('approved', true), 'send');
    assert.equal(alertDelivery('approved', false), 'hold');
    assert.equal(alertDelivery('approved', null), 'hold');
    assert.equal(alertDelivery('pending', true), 'drop');
    assert.equal(alertDelivery(null, false), 'drop');
    assert.equal(alertDelivery('approved', true, true), 'drop');
  });
});

describe('applyClaimResult', () => {
  it('records a failed claim and still lets the caller record the next queue', () => {
    const failed: string[] = [];
    assert.deepEqual(applyClaimResult({ message: 'cancel down' }, [{ id: 1 }], failed, 'tutor_cancel_emails'), []);
    assert.deepEqual(applyClaimResult(null, [{ id: 2 }], failed, 'tutor_alert_emails'), [{ id: 2 }]);
    assert.deepEqual(failed, ['tutor_cancel_emails']);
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