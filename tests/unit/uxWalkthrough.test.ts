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
  defaultSeriesStart,
  mainService,
  PENDING_NAME_HINT,
  profilePrice,
  servicePriceSummary,
  signupNameHint,
  CATEGORY_TEMPLATES,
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

describe('profile price', () => {
  const t = (name: string, minutes: number, price_ils: number) => ({ name, minutes, price_ils });

  it('leads with the main service and mentions a cheaper one on a second line', () => {
    const summary = servicePriceSummary([t('אימון אישי', 60, 190), t('אימון זוגי', 60, 250), t('שיחת היכרות', 30, 50)]);
    assert.deepEqual(summary, {
      price: '₪190',
      per: 'ל-60 דק׳',
      headline: '₪190 ל-60 דק׳',
      from: 'החל מ-\u2066₪50\u2069',
    });
  });

  it('skips the second line when the main service is already the cheapest paid one', () => {
    const summary = servicePriceSummary([t('אימון אישי', 60, 180), t('שיחת היכרות', 30, 0)]);
    assert.equal(summary?.headline, '₪180 ל-60 דק׳');
    assert.equal(summary?.from, null);
  });

  it('never leads with an intro call, and prefers a full session over a short one', () => {
    assert.equal(mainService([t('שיחת היכרות', 30, 50), t('אימון', 60, 200)])?.name, 'אימון');
    assert.equal(mainService([t('שיעור קצר', 30, 80), t('שיעור', 45, 120), t('כפול', 90, 220)])?.name, 'שיעור');
    // Only short or only intro services: still one main service.
    assert.equal(mainService([t('שיעור קצר', 30, 80), t('שיעור קצר יותר', 20, 60)])?.name, 'שיעור קצר יותר');
    assert.equal(mainService([t('שיחת היכרות', 30, 40)])?.name, 'שיחת היכרות');
    assert.equal(mainService([]), null);
  });

  it('is free only when every candidate is free', () => {
    assert.deepEqual(servicePriceSummary([t('שיעור', 60, 0)]), { price: 'חינם', per: '', headline: 'חינם', from: null });
  });

  it('falls back to the stored starting price without the services', () => {
    assert.deepEqual(profilePrice(undefined, 120), { price: 'החל מ-\u2066₪120\u2069', per: '' });
    assert.deepEqual(profilePrice([], 0), { price: 'חינם', per: '' });
    assert.equal(profilePrice(undefined, null), null);
    assert.deepEqual(profilePrice([t('אימון', 60, 190), t('שיחת היכרות', 30, 50)], 50), { price: '₪190', per: 'ל-60 דק׳' });
  });
});

describe('pending request without a name', () => {
  it('explains why approval is missing and what to do', () => {
    assert.match(PENDING_NAME_HINT, /אי אפשר לאשר/);
    assert.match(PENDING_NAME_HINT, /לדחות/);
  });
});

describe('sign-up name hint', () => {
  it('speaks to a pro on the join screens and to a client elsewhere', () => {
    assert.match(signupNameHint('/become-pro'), /ללקוחות/);
    assert.match(signupNameHint('/become-tutor'), /ללקוחות/);
    assert.equal(signupNameHint('/'), 'כך יופיע השם בשיעורים ובפנייה לבעל המקצוע.');
  });
});

describe('weekly lesson default start', () => {
  const mornings = [0, 1, 2, 3, 4].map((weekday) => ({ weekday, start_min: 6 * 60, end_min: 10 * 60 }));

  it('opens inside the working hours', () => {
    assert.deepEqual(defaultSeriesStart(mornings, 60), { weekday: 0, startMin: 360 });
    assert.deepEqual(
      defaultSeriesStart(
        [
          { weekday: 3, start_min: 17 * 60, end_min: 21 * 60 },
          { weekday: 2, start_min: 9 * 60, end_min: 9 * 60 + 30 },
        ],
        60,
      ),
      { weekday: 3, startMin: 17 * 60 },
    );
  });

  it('falls back to the earliest range, then to Sunday 16:00', () => {
    assert.deepEqual(defaultSeriesStart([{ weekday: 4, start_min: 600, end_min: 630 }], 60), { weekday: 4, startMin: 600 });
    assert.deepEqual(defaultSeriesStart([], 60), { weekday: 0, startMin: 960 });
  });
});

describe('wizard hour chips', () => {
  it('keeps every clock range in an LTR isolate', () => {
    for (const template of Object.values(CATEGORY_TEMPLATES)) {
      for (const preset of template.hours) {
        const bare = preset.label.replace(/\u2066[^\u2069]*\u2069/g, '');
        assert.doesNotMatch(bare, /\d/, preset.label);
      }
    }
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
