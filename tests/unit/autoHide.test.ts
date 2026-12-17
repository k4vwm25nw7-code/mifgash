/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';

import { NOTICE_AUTO_HIDE_MS, UNDO_MS, scheduleAutoHide } from '../../src/lib/autoHide.ts';

describe('undo window', () => {
  it('is five seconds, shorter than a confirmation notice', () => {
    assert.equal(UNDO_MS, 5_000);
    assert.ok(UNDO_MS < NOTICE_AUTO_HIDE_MS);
  });
});

describe('scheduleAutoHide', () => {
  it('hides a one-shot notice after 10 seconds, not before', () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      assert.equal(NOTICE_AUTO_HIDE_MS, 10_000);
      let hidden = 0;
      scheduleAutoHide(() => hidden++);
      mock.timers.tick(9_999);
      assert.equal(hidden, 0);
      mock.timers.tick(1);
      assert.equal(hidden, 1);
      mock.timers.tick(20_000);
      assert.equal(hidden, 1);
    } finally {
      mock.timers.reset();
    }
  });

  it('cancels the timer (unmount or a new notice)', () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      let hidden = 0;
      const cancel = scheduleAutoHide(() => hidden++);
      mock.timers.tick(5_000);
      cancel();
      mock.timers.tick(20_000);
      assert.equal(hidden, 0);
    } finally {
      mock.timers.reset();
    }
  });
});
