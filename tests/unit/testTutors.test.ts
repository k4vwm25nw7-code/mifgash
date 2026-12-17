/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { adminNoticeAction } from '../../supabase/functions/send-tutor-notices/adminNotice.ts';
import { isLaneTestEmail } from '../../src/lib/testTutors.ts';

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

  it('hides is_test tutors and their lessons from admins in RLS, with the same exemptions as everyone else', () => {
    const sql = readFileSync('supabase/migrations/0078_test_tutors_hidden_from_admin_rls.sql', 'utf8');
    const exempt =
      '(not is_test or (select public.test_tutors_visible()) or (select public.caller_is_throwaway_test()))';
    const tutors = sql.slice(sql.indexOf('alter policy tutors_select_authenticated'), sql.indexOf('alter policy bookings_'));
    assert.equal(tutors.split(exempt).length - 1, 2, 'approved branch and admin branch share one rule');
    assert.ok(tutors.includes('or id = (select auth.uid())'), 'the owner still reads its own row');
    const bookings = sql.slice(sql.indexOf('alter policy bookings_select_party_or_admin'));
    assert.ok(bookings.includes('(select public.is_admin()) and not public.tutor_hidden_from_admin(tutor_id)'));
    assert.ok(bookings.includes('public.can_access_student(student_profile_id)'));
    assert.ok(bookings.includes('or tutor_id = (select auth.uid())'));
    assert.ok(/revoke all on function public\.tutor_hidden_from_admin\(uuid\) from public, anon;/.test(sql));
    assert.equal(/\b(update|delete from|insert into|drop)\b/i.test(sql.replace(/^--.*$/gm, '')), false);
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
