import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { backStaysInWizard, groupStartsOpen, nextSteps, photoPreviewUri, selectedCountLabel } from '../../src/lib/tutorJoin.ts';

describe('selectedCountLabel', () => {
  it('shows only the title when nothing is chosen', () => {
    assert.equal(selectedCountLabel('לימודים', 0), 'לימודים');
  });

  it('counts chosen subjects, singular and plural', () => {
    assert.equal(selectedCountLabel('כלי נגינה', 1), 'כלי נגינה · נבחר 1');
    assert.equal(selectedCountLabel('לימודים', 2), 'לימודים · 2 נבחרו');
  });
});

describe('groupStartsOpen', () => {
  it('keeps every group collapsed on a new profile', () => {
    assert.equal(groupStartsOpen(false, 0), false);
    assert.equal(groupStartsOpen(false, 3), false);
  });

  it('opens only groups with chosen subjects on an existing profile', () => {
    assert.equal(groupStartsOpen(true, 0), false);
    assert.equal(groupStartsOpen(true, 1), true);
  });
});

describe('nextSteps', () => {
  it('lists photo, lesson types and hours in order', () => {
    assert.deepEqual(
      nextSteps(false).map((s) => s.key),
      ['photo', 'lessonTypes', 'hours'],
    );
  });

  it('marks only the photo as done, and only when there is one', () => {
    assert.deepEqual(
      nextSteps(true).map((s) => s.done),
      [true, false, false],
    );
    assert.deepEqual(
      nextSteps(false).map((s) => s.done),
      [false, false, false],
    );
  });
});

describe('photoPreviewUri', () => {
  it('prefers the saved photo', () => {
    assert.equal(photoPreviewUri('https://x/a.jpg?v=1', 'blob:draft'), 'https://x/a.jpg?v=1');
  });

  it('keeps showing the draft while it uploads after the first save', () => {
    assert.equal(photoPreviewUri(null, 'blob:draft'), 'blob:draft');
  });

  it('shows nothing without either', () => {
    assert.equal(photoPreviewUri(null, undefined), null);
    assert.equal(photoPreviewUri(null, null), null);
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
