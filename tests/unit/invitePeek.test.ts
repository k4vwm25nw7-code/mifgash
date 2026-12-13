import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { invitePeekFromRpc, type InvitePeekRow } from '../../src/lib/invitePeek.ts';

const row: InvitePeekRow = {
  kind: 'parent',
  student_name: null,
  inviter_name: 'אמא',
  expires_at: '2026-12-20T12:00:00.000Z',
  status: 'open',
};

describe('invitePeekFromRpc', () => {
  it('returns null for an empty RPC result (unknown token after migration 0023)', () => {
    assert.equal(invitePeekFromRpc(null, null), null);
  });

  it('returns null for legacy P0002 invite not found errors (pre-0023)', () => {
    assert.equal(invitePeekFromRpc(null, { message: 'invite not found' }), null);
  });

  it('returns the preview row when present', () => {
    assert.deepEqual(invitePeekFromRpc(row, null), row);
  });

  it('rethrows other RPC errors', () => {
    assert.throws(() => invitePeekFromRpc(null, { message: 'not authenticated' }), /not authenticated/);
  });
});