/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  customServiceStarted,
  formatPackage,
  PACKAGE_PAYMENT_NOTE,
  PACKAGE_PRICE_MAX,
  PACKAGE_SESSIONS_MAX,
  packageColumns,
  packageLabel,
  parsePackage,
} from '../../src/lib/domain.ts';

describe('display-only package', () => {
  it('formats a punch card and leaves the payment note between the client and the pro', () => {
    assert.equal(formatPackage(10, 1600), 'כרטיסייה של 10 ב-\u2066₪1,600\u2069');
    assert.equal(formatPackage(1, 50), 'כרטיסייה של 1 ב-\u2066₪50\u2069');
    assert.equal(packageLabel(10, 1600), formatPackage(10, 1600));
    assert.equal(packageLabel(null, null), null);
    assert.equal(packageLabel(10, null), null);
    assert.equal(packageLabel(null, 1600), null);
    assert.equal(packageLabel(0, 1600), null);
    assert.equal(PACKAGE_PAYMENT_NOTE, 'התשלום נעשה ישירות בין הלקוח לבעל המקצוע.');
    assert.equal(PACKAGE_PAYMENT_NOTE.includes('/'), false);
  });

  it('accepts a pair of positive integers and nothing else', () => {
    assert.equal(parsePackage('', ''), null);
    assert.equal(parsePackage('  ', ' '), null);
    assert.deepEqual(parsePackage('10', '1600'), { sessions: 10, price_ils: 1600 });
    assert.deepEqual(parsePackage('010', '1600'), { sessions: 10, price_ils: 1600 });
    assert.deepEqual(parsePackage(String(PACKAGE_SESSIONS_MAX), String(PACKAGE_PRICE_MAX)), {
      sessions: PACKAGE_SESSIONS_MAX,
      price_ils: PACKAGE_PRICE_MAX,
    });
    assert.deepEqual(parsePackage('0', '10'), { error: 'יש להזין מספר שלם וחיובי' });
    assert.deepEqual(parsePackage('1000', '10'), { error: 'עד 999 מפגשים, ובמחיר עד ₪10,000,000' });
    for (const [sessions, price] of [
      ['10', ''],
      ['', '1600'],
      ['0', '1600'],
      ['10', '0'],
      ['-1', '1600'],
      ['1.5', '1600'],
      ['10', '1e3'],
      [String(PACKAGE_SESSIONS_MAX + 1), '1600'],
      ['10', String(PACKAGE_PRICE_MAX + 1)],
    ] as const) {
      const parsed = parsePackage(sessions, price);
      assert.equal(parsed !== null && 'error' in parsed, true, `${sessions}/${price}`);
    }
    assert.deepEqual(packageColumns(null), { package_sessions: null, package_price_ils: null });
    assert.deepEqual(packageColumns({ sessions: 10, price_ils: 1600 }), {
      package_sessions: 10,
      package_price_ils: 1600,
    });
  });

  it('treats a started punch card as a started custom service', () => {
    assert.equal(customServiceStarted({ name: '', minutes: '60', price: '', packageSessions: '10', packagePrice: '' }), true);
    assert.equal(customServiceStarted({ name: '', minutes: '60', price: '', packageSessions: '', packagePrice: '1600' }), true);
    assert.equal(customServiceStarted({ name: '', minutes: '60', price: '', packageSessions: '  ', packagePrice: ' ' }), false);
    assert.equal(customServiceStarted({ name: '', minutes: '60', price: '' }), false);
  });

  it('trims input and hides a stored pair outside the check bounds', () => {
    assert.deepEqual(parsePackage(' 10 ', ' 1600 '), { sessions: 10, price_ils: 1600 });
    assert.equal(formatPackage(10, PACKAGE_PRICE_MAX), 'כרטיסייה של 10 ב-\u2066₪10,000,000\u2069');
    assert.equal(packageLabel(10, PACKAGE_PRICE_MAX), formatPackage(10, PACKAGE_PRICE_MAX));
    for (const pair of [
      [1.5, 1600],
      [10, 1.5],
      [PACKAGE_SESSIONS_MAX + 1, 1600],
      [10, PACKAGE_PRICE_MAX + 1],
      [-1, 1600],
    ] as const) {
      assert.equal(packageLabel(pair[0], pair[1]), null, String(pair));
    }
  });
});

describe('migration 0059 and 0060', () => {
  const add = readFileSync(new URL('../../supabase/migrations/0059_lesson_packages.sql', import.meta.url), 'utf8');
  const check = readFileSync(new URL('../../supabase/migrations/0060_lesson_packages_check.sql', import.meta.url), 'utf8');

  it('adds nullable package columns and column grants, and does not change policies', () => {
    assert.match(add, /add column package_sessions integer/);
    assert.match(add, /add column package_price_ils integer/);
    assert.match(add, /grant select \(package_sessions, package_price_ils\) on public\.lesson_types to anon, authenticated/);
    assert.match(add, /grant insert \(package_sessions, package_price_ils\) on public\.lesson_types to authenticated/);
    assert.match(add, /grant update \(package_sessions, package_price_ils\) on public\.lesson_types to authenticated/);
    assert.equal(PACKAGE_SESSIONS_MAX, 999);
    assert.equal(PACKAGE_PRICE_MAX, 10_000_000);
    assert.doesNotMatch(add, /policy|revoke|delete from|drop /i);
  });

  it('rejects a half-filled card, because a null BETWEEN makes a CHECK pass', () => {
    assert.match(check, /package_sessions is not null/);
    assert.match(check, /package_price_ils is not null/);
    assert.match(check, /package_sessions between 1 and 999/);
    assert.match(check, /package_price_ils between 1 and 10000000/);
    assert.doesNotMatch(check, /policy|revoke|delete from/i);
  });
});
