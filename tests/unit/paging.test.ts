/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

// Same logic as fetchAll in src/lib/api.ts (not imported: api pulls Supabase).
async function fetchAll<T>(
  fetchPage: (offset: number, wantCount: boolean) => Promise<{ rows: T[]; total: number | null }>,
): Promise<T[]> {
  const all: T[] = [];
  let total: number | null = null;
  for (;;) {
    const { rows, total: pageTotal } = await fetchPage(all.length, total === null);
    if (total === null && pageTotal !== null) total = pageTotal;
    if (rows.length === 0) break;
    all.push(...rows);
    if (total !== null && all.length >= total) break;
  }
  return all;
}

const PAGE = 1000;

describe('fetchAll', () => {
  it('loads all rows in one page with one request', async () => {
    let calls = 0;
    const rows = await fetchAll(async (offset, wantCount) => {
      calls++;
      assert.equal(offset, 0);
      assert.equal(wantCount, true);
      return { rows: ['a', 'b'], total: 2 };
    });
    assert.deepEqual(rows, ['a', 'b']);
    assert.equal(calls, 1);
  });

  it('pages when a cap splits rows across two requests', async () => {
    let calls = 0;
    const rows = await fetchAll(async (offset, wantCount) => {
      calls++;
      if (offset === 0) {
        assert.equal(wantCount, true);
        return { rows: Array.from({ length: PAGE }, (_, i) => i), total: PAGE + 50 };
      }
      assert.equal(offset, PAGE);
      assert.equal(wantCount, false);
      return { rows: Array.from({ length: 50 }, (_, i) => PAGE + i), total: null };
    });
    assert.equal(rows.length, PAGE + 50);
    assert.equal(calls, 2);
  });

  it('uses one request for an empty table', async () => {
    let calls = 0;
    const rows = await fetchAll(async (offset, wantCount) => {
      calls++;
      assert.equal(offset, 0);
      assert.equal(wantCount, true);
      return { rows: [], total: 0 };
    });
    assert.deepEqual(rows, []);
    assert.equal(calls, 1);
  });

  it('falls back to empty-page paging when count is null', async () => {
    let calls = 0;
    const rows = await fetchAll(async (offset, wantCount) => {
      calls++;
      if (offset === 0) {
        assert.equal(wantCount, true);
        return { rows: [1, 2], total: null };
      }
      assert.equal(offset, 2);
      return { rows: [], total: null };
    });
    assert.deepEqual(rows, [1, 2]);
    assert.equal(calls, 2);
  });
});