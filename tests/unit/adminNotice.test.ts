/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { adminNoticeRecipients, buildAdminNewTutorEmail } from '../../supabase/functions/send-tutor-notices/adminNotice.ts';
import { escapeHtml } from '../../supabase/functions/send-tutor-notices/notices.ts';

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
}

const ADDRESS_RE = /@[\w.-]+\.\w+/;

describe('buildAdminNewTutorEmail', () => {
  it('subject with name, newline collapsed, html escaping, RLM, admin link, no address', () => {
    const { subject, text, html } = buildAdminNewTutorEmail({
      tutorName: 'דנה\n<script>',
      subjects: ['מתמטיקה', 'א&ב'],
      priceIls: 150,
    });
    assert.equal(subject, 'פרופיל בעל מקצוע חדש ב־Leenk: דנה <script>');
    assert.ok(!subject.includes('\n'));
    assertRlmLines(text);
    assert.ok(text.includes('דנה <script>'), text);
    assert.ok(text.includes('מתמטיקה, א&ב'), text);
    assert.ok(text.includes('החל מ-₪150 לשיעור'), text);
    assert.ok(text.includes('mifgash-il.pages.dev/admin'), text);
    assertRtlTableInBody(html);
    assert.ok(html.includes(escapeHtml('דנה <script>')));
    assert.ok(html.includes('א&amp;ב'));
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('אישור בעמוד הניהול'));
    for (const part of [subject, text, html]) assert.ok(!ADDRESS_RE.test(part), part);
  });

  it('says ללא תשלום when every service is free (price 0)', () => {
    const { text, html } = buildAdminNewTutorEmail({
      tutorName: 'דנה',
      subjects: ['מתמטיקה'],
      priceIls: 0,
    });
    assert.ok(text.includes('ללא תשלום'), text);
    assert.ok(html.includes('ללא תשלום'), html);
    assert.ok(!text.includes('₪'), text);
    assert.ok(!html.includes('₪'), html);
    assert.ok(!text.includes('החל מ-'), text);
  });

  it('uses the lowest paid price when some services are free', () => {
    const { text, html } = buildAdminNewTutorEmail({
      tutorName: 'דנה',
      subjects: ['מתמטיקה'],
      priceIls: 80,
    });
    assert.ok(text.includes('החל מ-₪80 לשיעור'), text);
    assert.ok(html.includes('החל מ-<bdi dir="ltr">₪80</bdi> לשיעור'), html);
    assert.ok(!text.includes('ללא תשלום'), text);
    assert.ok(!html.includes('ללא תשלום'), html);
    assert.ok(!text.includes('₪0'), text);
    assert.ok(!html.includes('₪0'), html);
  });

  it('subject without name when tutor name is blank', () => {
    const { subject, text, html } = buildAdminNewTutorEmail({
      tutorName: '  \n  ',
      subjects: ['מתמטיקה'],
      priceIls: 120,
    });
    assert.equal(subject, 'פרופיל בעל מקצוע חדש ב־Leenk');
    assertRlmLines(text);
    assert.ok(text.includes('ממתין לאישור'), text);
    assert.ok(html.includes('/admin'), html);
    for (const part of [subject, text, html]) assert.ok(!ADDRESS_RE.test(part), part);
  });

  it('adds a gender line only when gender is women or men', () => {
    const base = { tutorName: 'דנה', subjects: ['יוגה'], priceIls: 120 };
    const women = buildAdminNewTutorEmail({ ...base, gender: 'women' });
    assert.equal(women.subject, 'פרופיל בעל מקצוע חדש ב־Leenk: דנה');
    assert.ok(women.text.includes('מגדר: אישה'), women.text);
    assert.ok(women.html.includes('מגדר: אישה'), women.html);
    assert.ok(!women.text.includes('מגדר: גבר'), women.text);
    assertRlmLines(women.text);
    assert.doesNotMatch(women.text, /מורה\/ה/);
    assert.doesNotMatch(women.html, /מורה\/ה/);
    const men = buildAdminNewTutorEmail({ ...base, gender: 'men' });
    assert.ok(men.text.includes('מגדר: גבר'), men.text);
    assert.ok(men.html.includes('מגדר: גבר'), men.html);
    assert.ok(!men.text.includes('מגדר: אישה'), men.text);
    for (const gender of [null, undefined, 'other'] as const) {
      const { text, html } = buildAdminNewTutorEmail({ ...base, gender });
      assert.ok(!text.includes('מגדר'), text);
      assert.ok(!html.includes('מגדר'), html);
    }
  });

  it('selects tutors.gender for both new-tutor notice queries', () => {
    const src = readFileSync(
      new URL('../../supabase/functions/send-tutor-notices/index.ts', import.meta.url),
      'utf8',
    );
    const selects = [...src.matchAll(/\.from\('tutors'\)\s*\.select\('([^']+)'\)/g)].map((m) => m[1]);
    const profileSelects = selects.filter((s) => s.includes('price_ils') && s.includes('subjects'));
    assert.equal(profileSelects.length, 2);
    for (const columns of profileSelects) {
      assert.ok(
        columns.split(',').map((c) => c.trim()).includes('gender'),
        columns,
      );
    }
  });
});
describe('adminNoticeRecipients', () => {
  const phoneOnly = { id: 'a', email: null, phone: '+972501234567' };
  const operator = { id: 'b', email: 'Ops@Mifgash.test' };
  const other = { id: 'c', email: 'other@mifgash.test' };

  it('keeps an admin with only a phone, so the notice reaches it by WhatsApp or in the app', () => {
    assert.deepEqual(adminNoticeRecipients([phoneOnly], 'ops@mifgash.test'), [phoneOnly]);
    assert.deepEqual(adminNoticeRecipients([phoneOnly], ''), [phoneOnly]);
  });

  it('leaves out the login whose email already gets the operator mail', () => {
    assert.deepEqual(adminNoticeRecipients([phoneOnly, operator, other], ' ops@mifgash.test '), [phoneOnly, other]);
  });

  it('keeps every admin when there is no operator address, once each', () => {
    assert.deepEqual(adminNoticeRecipients([operator, other, operator], ''), [operator, other]);
  });
});
