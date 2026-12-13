import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { canLeaveFamily, canRemoveMember } from '../../src/lib/domain.ts';

const parent = { user_id: 'u1', family_id: 'f1', role: 'parent' } as const;
const child = { user_id: 'u2', family_id: 'f1', role: 'child' } as const;
const stranger = { user_id: 'u3', family_id: 'f2', role: 'parent' } as const;
const parent2 = { user_id: 'u4', family_id: 'f1', role: 'parent' } as const;
const sibling = { user_id: 'u5', family_id: 'f1', role: 'child' } as const;

describe('canLeaveFamily', () => {
  it('needs another login in the family', () => {
    assert.equal(canLeaveFamily([parent]), false);
    assert.equal(canLeaveFamily([]), false);
    assert.equal(canLeaveFamily([parent, child]), true);
  });
});

describe('canRemoveMember', () => {
  it('lets a parent remove a child or another parent of the same family', () => {
    const family = [parent, parent2, child, sibling];
    assert.equal(canRemoveMember(parent, child, family), true);
    assert.equal(canRemoveMember(parent, parent2, family), true);
  });

  it('never lets a child remove anyone', () => {
    const family = [parent, parent2, child, sibling];
    assert.equal(canRemoveMember(child, parent, family), false);
    assert.equal(canRemoveMember(child, parent2, family), false);
    assert.equal(canRemoveMember(child, sibling, family), false);
    assert.equal(canRemoveMember(child, child, family), false);
  });

  it('never offers removing yourself, a login of another family, or the only login', () => {
    assert.equal(canRemoveMember(parent, parent, [parent, child]), false);
    assert.equal(canRemoveMember(parent, stranger, [parent, child, stranger]), false);
    assert.equal(canRemoveMember(parent, child, [parent]), false);
  });
});
