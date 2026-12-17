/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { escapeHtml } from '../../supabase/functions/send-tutor-notices/notices.ts';
import { buildContentReportEmail } from '../../supabase/functions/send-tutor-notices/reportNotice.ts';

const RLM = '\u200F';

describe('buildContentReportEmail', () => {
  it('names the target and reason, escapes details, and links to admin', () => {
    const { subject, text, html } = buildContentReportEmail({
      targetType: 'review',
      reason: 'harassment',
      details: 'שורה\n<script>',
      reportId: 'abc-1',
    });
    assert.equal(subject, 'דיווח חדש ב־Leenk: ביקורת');
    assert.ok(!subject.includes('\n'));
    for (const line of text.split('\n')) {
      assert.equal(line.charCodeAt(0), 0x200f, line);
    }
    assert.ok(text.includes(`${RLM}סיבה: הטרדה`));
    assert.ok(text.includes('שורה <script>'));
    assert.ok(text.includes('abc-1'));
    assert.ok(text.includes('mifgash-il.pages.dev/admin'));
    assert.ok(html.includes('dir="rtl"'));
    assert.ok(html.includes(escapeHtml('שורה <script>')));
    assert.doesNotMatch(`${subject}\n${text}`, /מורה\/|תלמיד\/|\/ה/);
  });

  it('omits an empty detail line', () => {
    const { text } = buildContentReportEmail({
      targetType: 'tutor',
      reason: 'other',
      details: '   ',
      reportId: 'id',
    });
    assert.equal(text.includes('פירוט'), false);
    assert.ok(text.includes('פרופיל'));
  });
});
