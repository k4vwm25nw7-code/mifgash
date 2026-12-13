/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

function sqlPattern(): string {
  const sql = readFileSync('supabase/migrations/0021_cleanup_stale_test_users.sql', 'utf8');
  const match = sql.match(/u\.email ~ '(\^test-\(e2e\|student\|tutor\|admin\)-\[0-9a-f-\]\{36\}@example\\.com\$)'/);
  assert.ok(match, 'expected anchored email regex in 0021');
  return match[1];
}

function scriptPattern(): string {
  const js = readFileSync('scripts/cleanup-test-users.mjs', 'utf8');
  const match = js.match(/TEST_EMAIL = \/(\^test-\(e2e\|student\|tutor\|admin\)-\[0-9a-f-\]\{36\}@example\\.com\$)\//);
  assert.ok(match, 'expected TEST_EMAIL regex in cleanup-test-users.mjs');
  return match[1];
}

describe('cleanup stale test users email pattern', () => {
  it('matches the regex in scripts/cleanup-test-users.mjs', () => {
    assert.equal(sqlPattern(), scriptPattern());
  });
});