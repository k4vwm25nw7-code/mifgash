/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { adminNoticeAction } from '../../supabase/functions/send-tutor-notices/adminNotice.ts';
import {
  hideTestTutorsFromViewer,
  isLaneTestEmail,
} from '../../src/lib/testTutors.ts';

const LANE = 'test-e2e390-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com';
const FITNESS_LANE = 'test-e2e210-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com';
const THROWAWAY = 'test-e2e-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com';
const REAL = 'owner@example.com';

describe('lane test tutors stay off real admins', () => {
  it('treats every test-<prefix>-<uuid>@example.com login as a lane test, including e2e210', () => {
    assert.equal(isLaneTestEmail(FITNESS_LANE), true);
    assert.equal(isLaneTestEmail(LANE), true);
    assert.equal(isLaneTestEmail(THROWAWAY), true);
    assert.equal(isLaneTestEmail(' TEST-E2E210-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com '), true);
    assert.equal(isLaneTestEmail(REAL), false);
    assert.equal(isLaneTestEmail('demo-tutor-1@example.com'), false);
    assert.equal(isLaneTestEmail(''), false);
    assert.equal(isLaneTestEmail(null), false);
  });

  it('hides is_test profiles from a real account, and keeps them for localhost and throwaway logins', () => {
    assert.equal(hideTestTutorsFromViewer({ origin: 'https://mifgash-il.pages.dev', email: REAL }), true);
    assert.equal(hideTestTutorsFromViewer({ origin: null, email: null }), true);
    assert.equal(hideTestTutorsFromViewer({ origin: 'http://localhost:8081', email: REAL }), false);
    assert.equal(hideTestTutorsFromViewer({ origin: 'http://127.0.0.1:8081', email: null }), false);
    assert.equal(hideTestTutorsFromViewer({ origin: 'https://mifgash-il.pages.dev', email: THROWAWAY }), false);
    // A lane prefix is not the 0036 throwaway pattern, so off localhost it stays hidden.
    assert.equal(hideTestTutorsFromViewer({ origin: 'https://mifgash-il.pages.dev', email: FITNESS_LANE }), true);
  });

  it('does not deliver an admin notice for an is_test profile', () => {
    assert.equal(adminNoticeAction(true), 'skip');
    assert.equal(adminNoticeAction(false), 'send');
    assert.equal(adminNoticeAction(null), 'send');
    assert.equal(adminNoticeAction(undefined), 'send');
  });

  it('keeps the SQL lane pattern identical to the app and does not replace a policy', () => {
    const sql = readFileSync('supabase/migrations/0077_hide_test_tutors_from_admin.sql', 'utf8');
    const match = sql.match(/lower\(coalesce\(p_email, ''\)\) ~ '(\^test-\[a-z0-9\]\+-\[0-9a-f-\]\{36\}@example\\.com\$)'/);
    assert.ok(match, 'expected is_lane_test_email pattern in 0077');
    const pattern = match[1].replace(/\\\\/g, '\\');
    assert.equal(pattern, '^test-[a-z0-9]+-[0-9a-f-]{36}@example\\.com$');
    assert.equal(new RegExp(pattern).test(FITNESS_LANE), true);
    assert.equal(new RegExp(pattern).test(REAL), false);
    assert.equal(sql.includes('drop policy'), false);
    assert.equal(sql.includes('create policy'), false);
    assert.ok(sql.includes('502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa'));
  });

  it('the sender drops an is_test profile before any admin delivery', () => {
    const src = readFileSync('supabase/functions/send-tutor-notices/index.ts', 'utf8');
    const adminBlock = src.slice(src.indexOf("from('admin_tutor_notice_emails')"));
    const skipAt = adminBlock.indexOf('adminNoticeAction');
    const deliverAt = adminBlock.indexOf('deliverAdminNotice');
    assert.ok(skipAt > 0 && deliverAt > skipAt, 'adminNoticeAction must run before deliverAdminNotice');
  });
});
