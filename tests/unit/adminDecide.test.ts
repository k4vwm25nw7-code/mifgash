/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { updateThenReload } from '../../src/lib/domain.ts';

describe('updateThenReload', () => {
  it('returns the reloaded data when both steps succeed', async () => {
    assert.deepEqual(await updateThenReload(async () => {}, async () => 7), { kind: 'ok', data: 7 });
  });

  it('reports a failed update with its error and skips the reload', async () => {
    let reloaded = false;
    const err = new Error('tutor has no lesson types');
    const out = await updateThenReload(
      async () => {
        throw err;
      },
      async () => {
        reloaded = true;
      },
    );
    assert.deepEqual(out, { kind: 'update_failed', error: err });
    assert.equal(reloaded, false);
  });

  it('tells a failed reload apart from a failed update', async () => {
    const out = await updateThenReload(async () => {}, async () => {
      throw new Error('network');
    });
    assert.deepEqual(out, { kind: 'reload_failed' });
  });
});
