/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { browseQueryToAlertPayload, alertSummary, priceSummary } from '../../src/lib/tutorAlerts.ts';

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

  it('priceSummary formats a cap', () => {
    assert.equal(priceSummary(100), 'עד ₪100');
    assert.equal(priceSummary(null), '');
  });
});