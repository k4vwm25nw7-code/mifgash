import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { pullRefreshesSearch, SEARCH_PULL_PX, searchResultOnFailure } from '../../src/lib/searchRefresh.ts';

describe('pullRefreshesSearch', () => {
  it('reloads only a long enough downward pull at the top', () => {
    assert.equal(pullRefreshesSearch(true, SEARCH_PULL_PX), true);
    assert.equal(pullRefreshesSearch(true, SEARCH_PULL_PX - 1), false);
    assert.equal(pullRefreshesSearch(false, SEARCH_PULL_PX + 40), false);
    assert.equal(pullRefreshesSearch(true, -SEARCH_PULL_PX), false);
  });
});

describe('searchResultOnFailure', () => {
  const query = { subjects: ['מתמטיקה'] };

  it('keeps the list already shown for this query', () => {
    const prev = { query, tutors: [{ id: 'a' }], weekIds: new Set<string>() };
    assert.equal(searchResultOnFailure(prev, query), prev);
  });

  it('records an error when nothing is on screen yet', () => {
    assert.deepEqual(searchResultOnFailure(null, query), { query });
    assert.deepEqual(searchResultOnFailure({ query }, query), { query });
    const other = { subjects: ['אנגלית'] };
    assert.deepEqual(searchResultOnFailure({ query, tutors: [{ id: 'a' }] }, other), { query: other });
  });
});
