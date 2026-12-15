/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildAdminNewTutorEmail } from '../../supabase/functions/send-tutor-notices/adminNotice.ts';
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
    assert.equal(subject, 'פרופיל מורה חדש במפגש: דנה <script>');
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
    assert.equal(subject, 'פרופיל מורה חדש במפגש');
    assertRlmLines(text);
    assert.ok(text.includes('ממתין לאישור'), text);
    assert.ok(html.includes('/admin'), html);
    for (const part of [subject, text, html]) assert.ok(!ADDRESS_RE.test(part), part);
  });
});