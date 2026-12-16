/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LESSON_REMINDER_ACTION, LESSON_REMINDER_OFFER, shouldRequestPushPermission } from '../../src/lib/pushPrompt.ts';

describe('shouldRequestPushPermission', () => {
  it('does not ask at sign-in, and asks from a booking or the profile when permission is still missing', () => {
    assert.equal(shouldRequestPushPermission('sign-in', false), false);
    assert.equal(shouldRequestPushPermission('booking', false), true);
    assert.equal(shouldRequestPushPermission('profile', false), true);
    assert.equal(shouldRequestPushPermission('booking', true), false);
    assert.equal(shouldRequestPushPermission('profile', true), false);
  });

  it('explains lesson reminders without a slash gender form', () => {
    assert.match(LESSON_REMINDER_OFFER, /תזכורת/);
    assert.equal(LESSON_REMINDER_ACTION, 'הפעלת תזכורות');
    assert.equal(LESSON_REMINDER_OFFER.includes('/'), false);
  });
});
