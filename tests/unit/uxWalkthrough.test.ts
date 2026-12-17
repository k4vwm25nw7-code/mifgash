import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  accountNameError,
  activeFilterCount,
  approvalUpdateMessage,
  canApproveStudent,
  filterChipKeys,
  isFreshSignup,
  isPlaceholderName,
  isSoloSelfFamily,
  profilePreviewPrice,
} from '../../src/lib/domain.ts';

describe('sign-up name', () => {
  it('treats the stored placeholders as missing', () => {
    assert.equal(isPlaceholderName(''), true);
    assert.equal(isPlaceholderName('  '), true);
    assert.equal(isPlaceholderName('תלמיד/ה'), true);
    assert.equal(isPlaceholderName('ללא שם'), true);
    assert.equal(isPlaceholderName('נועה'), false);
    assert.equal(canApproveStudent('ללא שם'), false);
    assert.equal(canApproveStudent('נועה'), true);
  });

  it('requires a real name, and only for a fresh sign-up', () => {
    assert.equal(accountNameError(''), 'יש להזין שם');
    assert.equal(accountNameError('ללא שם'), 'יש להזין שם');
    assert.equal(accountNameError('נועה'), null);
    const now = Date.parse('2026-06-01T12:00:00Z');
    assert.equal(isFreshSignup('2026-06-01T11:50:00Z', now), true);
    assert.equal(isFreshSignup('2026-05-01T12:00:00Z', now), false);
    assert.equal(isFreshSignup(null, now), false);
  });
});

describe('approval update', () => {
  it('does not claim an email was sent when the account has none', () => {
    const phone = approvalUpdateMessage(false);
    assert.match(phone, /נעדכן אותך ב-SMS או בוואטסאפ/);
    assert.doesNotMatch(phone, /נשלח לך מייל/);
    assert.match(approvalUpdateMessage(true), /ב-SMS, בוואטסאפ או במייל/);
  });
});

describe('profile preview price', () => {
  it('leads with the main service and mentions a cheaper one on a second line', () => {
    const preview = profilePreviewPrice([
      { minutes: 60, price: 190 },
      { minutes: 60, price: 250 },
      { minutes: 30, price: 50 },
    ]);
    assert.deepEqual(preview, { headline: 'מ-₪190 ל-60 דק׳', from: 'החל מ-₪50' });
  });

  it('skips the second line when the main service is already the cheapest paid one', () => {
    const preview = profilePreviewPrice([
      { minutes: 60, price: 180 },
      { minutes: 30, price: 0 },
    ]);
    assert.deepEqual(preview, { headline: 'מ-₪180 ל-60 דק׳', from: null });
  });
});

describe('solo family', () => {
  it('is a parent alone with one profile', () => {
    assert.equal(isSoloSelfFamily({ members: [{ role: 'parent' }], profiles: [{}] }), true);
    assert.equal(isSoloSelfFamily({ members: [{ role: 'parent' }, { role: 'child' }], profiles: [{}] }), false);
    assert.equal(isSoloSelfFamily({ members: [{ role: 'child' }], profiles: [{}] }), false);
  });
});

describe('filter chips', () => {
  it('counts one chip per removable filter, including domain, mode and week', () => {
    const query = {
      domain: 'fitness' as const,
      locality: 1,
      mode: 'at_home' as const,
      week: true,
      subjects: ['פילאטיס מזרן'],
      levels: ['מתחילים'],
    };
    assert.deepEqual(filterChipKeys(query), [
      'domain',
      'locality',
      'mode',
      'week',
      'subject:פילאטיס מזרן',
      'level:מתחילים',
    ]);
    assert.equal(activeFilterCount(query), filterChipKeys(query).length);
  });
});
