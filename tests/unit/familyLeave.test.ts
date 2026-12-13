import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { canLeaveFamily, canRemoveMember } from '../../src/lib/domain.ts';

const parent = { user_id: 'u1', family_id: 'f1' };
const child = { user_id: 'u2', family_id: 'f1' };
const stranger = { user_id: 'u3', family_id: 'f2' };

describe('canLeaveFamily', () => {
  it('needs another login in the family', () => {
    assert.equal(canLeaveFamily([parent]), false);
    assert.equal(canLeaveFamily([]), false);
    assert.equal(canLeaveFamily([parent, child]), true);
  });
});

describe('canRemoveMember', () => {
  it('lets any member remove another login of the same family', () => {
    assert.equal(canRemoveMember(parent, child, [parent, child]), true);
    assert.equal(canRemoveMember(child, parent, [parent, child]), true);
  });

  it('never offers removing yourself, a login of another family, or the only login', () => {
    assert.equal(canRemoveMember(parent, parent, [parent, child]), false);
    assert.equal(canRemoveMember(parent, stranger, [parent, child, stranger]), false);
    assert.equal(canRemoveMember(parent, child, [parent]), false);
  });
});
