import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { backStaysInWizard, selectedCountLabel } from '../../src/lib/tutorJoin.ts';

describe('selectedCountLabel', () => {
  it('shows only the title when nothing is chosen', () => {
    assert.equal(selectedCountLabel('לימודים', 0), 'לימודים');
  });

  it('counts chosen subjects, singular and plural', () => {
    assert.equal(selectedCountLabel('כלי נגינה', 1), 'כלי נגינה · נבחר 1');
    assert.equal(selectedCountLabel('לימודים', 2), 'לימודים · 2 נבחרו');
  });
});

describe('backStaysInWizard', () => {
  it('turns native back into the previous step after the first step', () => {
    assert.equal(backStaysInWizard('android', 'ready', 2), true);
    assert.equal(backStaysInWizard('ios', 'ready', 1), true);
  });

  it('lets back leave on the first step, after sending and on web', () => {
    assert.equal(backStaysInWizard('android', 'ready', 0), false);
    assert.equal(backStaysInWizard('android', 'done', 3), false);
    assert.equal(backStaysInWizard('android', 'checking', 0), false);
    assert.equal(backStaysInWizard('web', 'ready', 2), false);
  });
});
