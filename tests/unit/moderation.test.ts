/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BLOCK_BUTTON_LABEL,
  BLOCKED_BUTTON_LABEL,
  BLOCKED_HINT,
  BLOCKED_PROFILE_TITLE,
  blockedBookingMessage,
  blockedUserIds,
  CONTACT_FORBIDDEN_MESSAGE,
  excludeBlocked,
  forbidsContact,
  forbidsContactWith,
  hidesFromLists,
  mapBlockError,
  mapReportError,
  REPORT_DETAILS_MAX,
  REPORT_DUPLICATE_MESSAGE,
  REPORT_FAILED_MESSAGE,
  REPORT_LIMIT_MESSAGE,
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  REPORT_SENT_MESSAGE,
  REPORT_TARGET_LABELS,
  reportReasonLabel,
  reportTargetLabel,
  settleBlockCheck,
  UNBLOCK_BUTTON_LABEL,
  UNBLOCK_FAILED_MESSAGE,
  validateReportDetails,
} from '../../src/lib/moderation.ts';
import { REPORT_REASON_LABELS as MAIL_REASONS, REPORT_TARGET_LABELS as MAIL_TARGETS } from '../../supabase/functions/send-tutor-notices/reportNotice.ts';

const HEBREW = [
  ...Object.values(REPORT_REASON_LABELS),
  ...Object.values(REPORT_TARGET_LABELS),
  ...REPORT_REASONS.map((reason) => reason.label),
  BLOCK_BUTTON_LABEL,
  BLOCKED_BUTTON_LABEL,
  BLOCKED_HINT,
  UNBLOCK_BUTTON_LABEL,
  UNBLOCK_FAILED_MESSAGE,
  BLOCKED_PROFILE_TITLE,
  CONTACT_FORBIDDEN_MESSAGE,
  REPORT_SENT_MESSAGE,
  REPORT_FAILED_MESSAGE,
  mapBlockError('no user'),
  mapBlockError('cannot block self'),
  mapBlockError('not allowed'),
  mapBlockError('not signed in'),
  mapBlockError('other'),
  mapReportError('too many reports'),
  mapReportError('already reported'),
  validateReportDetails('x'.repeat(REPORT_DETAILS_MAX + 1)) ?? '',
];

describe('moderation copy and filters', () => {
  it('keeps report labels aligned with the admin email', () => {
    assert.deepEqual(REPORT_REASON_LABELS, MAIL_REASONS);
    assert.deepEqual(REPORT_TARGET_LABELS, MAIL_TARGETS);
    assert.equal(reportReasonLabel('spam'), 'ספאם');
    assert.equal(reportReasonLabel('nope'), 'אחר');
    assert.equal(reportTargetLabel('booking'), 'הודעה');
    assert.equal(reportTargetLabel('nope'), 'תוכן');
  });

  it('tells the person the same button undoes a block', () => {
    assert.equal(BLOCK_BUTTON_LABEL, 'חסימה');
    assert.equal(BLOCKED_BUTTON_LABEL, 'נחסם');
    assert.equal(UNBLOCK_BUTTON_LABEL, 'ביטול חסימה');
    assert.equal(
      BLOCKED_HINT,
      'המשתמש נחסם. אפשר לבטל את החסימה בלחיצה נוספת על הכפתור או בפרופיל.',
    );
    assert.equal(UNBLOCK_FAILED_MESSAGE, 'לא ניתן לבטל את החסימה. נסו שוב.');
  });

  it('has no slash gender form', () => {
    for (const text of HEBREW) assert.doesNotMatch(text, /מורה\/|תלמיד\/|\/ה/);
  });

  it('accepts optional details up to the limit', () => {
    assert.equal(validateReportDetails(''), null);
    assert.equal(validateReportDetails('  '), null);
    assert.equal(validateReportDetails('x'.repeat(REPORT_DETAILS_MAX)), null);
    assert.match(validateReportDetails('x'.repeat(REPORT_DETAILS_MAX + 1)) ?? '', /ארוך מדי/);
  });

  it('hides people the caller blocked, and forbids contact in either direction', () => {
    assert.equal(hidesFromLists('none'), false);
    assert.equal(hidesFromLists('blocked_by'), false);
    assert.equal(hidesFromLists('blocked'), true);
    assert.equal(hidesFromLists('both'), true);
    assert.equal(forbidsContact('none'), false);
    assert.equal(forbidsContact('blocked'), true);
    assert.equal(forbidsContact('blocked_by'), true);
    assert.equal(forbidsContact('both'), true);
    const blocked = new Set(['a']);
    const blockedBy = new Set(['b']);
    assert.equal(forbidsContactWith('a', blocked, blockedBy), true);
    assert.equal(forbidsContactWith('b', blocked, blockedBy), true);
    assert.equal(forbidsContactWith('c', blocked, blockedBy), false);
  });

  it('fails closed when the block check cannot be loaded', async () => {
    assert.equal(await settleBlockCheck(Promise.reject(new Error('network'))), 'unknown');
    assert.equal(await settleBlockCheck(Promise.resolve('none')), 'none');
    assert.equal(await settleBlockCheck(Promise.resolve('blocked_by')), 'blocked_by');
    assert.equal(forbidsContact('unknown'), true);
    assert.equal(hidesFromLists('unknown'), false);
  });

  it('maps a block on booking and a report limit to Hebrew', () => {
    assert.equal(blockedBookingMessage('blocked user'), CONTACT_FORBIDDEN_MESSAGE);
    assert.equal(blockedBookingMessage('slot not available'), null);
    assert.equal(mapReportError('too many reports'), REPORT_LIMIT_MESSAGE);
    assert.equal(mapReportError('already reported'), REPORT_DUPLICATE_MESSAGE);
    assert.equal(mapReportError('network down'), REPORT_FAILED_MESSAGE);
    assert.deepEqual(
      blockedUserIds([
        { id: '1', blocked_id: 'tutor', label: '', created_at: '' },
        { id: '2', blocked_id: null, label: 'בדיקה', created_at: '' },
      ]),
      ['tutor'],
    );
  });

  it('drops blocked tutors from a list without changing the source', () => {
    const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const visible = excludeBlocked(rows, new Set(['b']));
    assert.deepEqual(visible.map((row) => row.id), ['a', 'c']);
    assert.deepEqual(rows.map((row) => row.id), ['a', 'b', 'c']);
    assert.equal(excludeBlocked(rows, new Set()).length, 3);
  });
});
