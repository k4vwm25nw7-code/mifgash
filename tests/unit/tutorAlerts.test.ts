/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  browseQueryToAlertPayload,
  alertSummary,
  hasStorableAlertPayload,
  newTutorAlertCopy,
  priceSummary,
} from '../../src/lib/tutorAlerts.ts';

describe('browseQueryToAlertPayload', () => {
  it('copies browse filters and drops day', () => {
    assert.deepEqual(
      browseQueryToAlertPayload({
        domain: 'academic',
        subjects: ['מתמטיקה', 'פיזיקה'],
        levels: ['בגרויות'],
        locality: 5000,
        mode: 'online',
        maxPrice: 150,
        day: '2026-12-15',
      }),
      {
        domain: 'academic',
        subjects: ['מתמטיקה', 'פיזיקה'],
        levels: ['בגרויות'],
        locality: 5000,
        mode: 'online',
        max_price: 150,
      },
    );
  });

  it('omits empty picks', () => {
    assert.deepEqual(browseQueryToAlertPayload({ subjects: [], locality: 300 }), { locality: 300 });
  });

  it('stores one mode in the legacy column and several in modes', () => {
    assert.deepEqual(browseQueryToAlertPayload({ mode: ['online'] }), { mode: 'online' });
    assert.deepEqual(browseQueryToAlertPayload({ mode: 'at_home' }), { mode: 'at_home' });
    assert.deepEqual(browseQueryToAlertPayload({ mode: ['online', 'at_home'], domain: 'fitness' }), {
      domain: 'fitness',
      modes: ['online', 'at_home'],
    });
    assert.equal(hasStorableAlertPayload({ mode: ['online', 'in_person'] }), true);
  });
});

describe('newTutorAlertCopy', () => {
  it('says when the matches are only examples', () => {
    assert.equal(
      newTutorAlertCopy({ bookable: 0, demos: 3, pro: 'מורה' }),
      'כרגע רק פרופילים לדוגמה. לעדכן כשמצטרף מורה שאפשר לקבוע אצלו?',
    );
    assert.equal(
      newTutorAlertCopy({ bookable: 1, demos: 3, pro: 'מאמן' }),
      'לעדכן כשמצטרף מאמן שמתאים לחיפוש?',
    );
    assert.equal(
      newTutorAlertCopy({ bookable: 0, demos: 0, pro: 'בעל מקצוע' }),
      'לעדכן כשמצטרף בעל מקצוע שמתאים לחיפוש?',
    );
  });
});

describe('hasStorableAlertPayload', () => {
  it('ignores day-only browse state', () => {
    assert.equal(hasStorableAlertPayload({ day: '2026-12-15' }), false);
    assert.equal(hasStorableAlertPayload({ domain: 'academic', day: '2026-12-15' }), true);
  });

  it('does not store the week chip on its own', () => {
    assert.equal(hasStorableAlertPayload({ week: true }), false);
    assert.deepEqual(browseQueryToAlertPayload({ week: true, domain: 'fitness', levels: ['אחרי לידה'] }), {
      domain: 'fitness',
      levels: ['אחרי לידה'],
    });
    assert.equal(alertSummary({ id: 'a', domain: 'fitness', levels: ['אחרי לידה', 'מקצוענים'] }), 'ספורט · אחרי לידה \u2066+1\u2069');
  });
});

describe('alertSummary', () => {
  it('joins filter parts in Hebrew', () => {
    const text = alertSummary(
      {
        id: 'a',
        domain: 'music',
        subjects: ['גיטרה', 'פסנתר'],
        levels: ['מתחילים'],
        locality: 1,
        mode: 'in_person',
        max_price: 200,
        active: true,
        created_at: '',
      },
      'תל אביב',
    );
    assert.ok(text.includes('מוזיקה'));
    assert.ok(text.includes('גיטרה'));
    assert.ok(text.includes('בתל אביב'));
    assert.ok(text.includes('פרונטלי'));
    assert.ok(text.includes('₪200'));
  });

  it('joins several locations and still reads a legacy single mode', () => {
    assert.equal(
      alertSummary({ id: 'a', domain: 'fitness', modes: ['online', 'at_home'] }),
      'ספורט · אונליין, אצל המאמן',
    );
    assert.equal(alertSummary({ id: 'a', mode: 'online' }), 'אונליין בלבד');
    assert.equal(
      alertSummary({ id: 'a', mode: 'in_person', modes: ['online', 'at_home'] }),
      'אונליין, אצל בעל המקצוע',
    );
  });

  it('priceSummary formats a cap', () => {
    assert.equal(priceSummary(100), 'עד ₪100');
    assert.equal(priceSummary(null), '');
  });
});