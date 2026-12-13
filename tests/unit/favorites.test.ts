import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { toggleFavorite } from '../../src/lib/favorites.ts';

const sorted = (ids: Set<string>) => [...ids].sort();

describe('toggleFavorite', () => {
  it('adds and removes an id', () => {
    const added = toggleFavorite(new Set(['a']), 'b', true);
    assert.deepEqual(sorted(added), ['a', 'b']);
    assert.deepEqual(sorted(toggleFavorite(added, 'a', false)), ['b']);
  });

  it('is idempotent', () => {
    assert.deepEqual(sorted(toggleFavorite(new Set(['a']), 'a', true)), ['a']);
    assert.deepEqual(sorted(toggleFavorite(new Set(['a']), 'b', false)), ['a']);
  });

  it('rolls a failed toggle back to the previous set', () => {
    const before = new Set(['a', 'b']);
    for (const [id, on] of [['c', true], ['a', false]] as const) {
      assert.deepEqual(sorted(toggleFavorite(toggleFavorite(before, id, on), id, !on)), sorted(before));
    }
  });

  it('never mutates its input', () => {
    const input = new Set(['a']);
    const added = toggleFavorite(input, 'b', true);
    const removed = toggleFavorite(input, 'a', false);
    assert.deepEqual(sorted(input), ['a']);
    assert.notEqual(added, input);
    assert.notEqual(removed, input);
  });
});
