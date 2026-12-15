/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  formatPackage,
  lowPunchCards,
  mapPunchError,
  PACKAGE_PAYMENT_NOTE,
  PACKAGE_SESSIONS_MAX,
  parsePunchSize,
  PUNCH_LOW_REMAINING,
  punchHint,
  punchLine,
  punchPair,
  suggestedPunch,
} from '../../src/lib/domain.ts';

const type = (id: string, sessions: number | null, price: number | null) => ({
  id,
  package_sessions: sessions,
  package_price_ils: price,
});

describe('punch counter', () => {
  it('formats the remaining line and a hint only at 1 or 0', () => {
    assert.equal(punchLine(2, 10), 'נשארו 2 מתוך 10');
    assert.equal(punchLine(0, 10), 'נשארו 0 מתוך 10');
    assert.equal(punchLine(1, 10), 'נשאר 1 מתוך 10');
    assert.equal(punchHint(2), null);
    assert.equal(punchHint(1), 'נשאר מפגש אחרון');
    assert.equal(punchHint(0), 'הכרטיסייה נגמרה');
    assert.equal(PUNCH_LOW_REMAINING, 2);
    for (const text of [punchLine(2, 10), punchLine(1, 10), punchHint(1), punchHint(0), mapPunchError('punch full')]) {
      assert.ok(text);
      assert.equal(text.includes('/'), false);
    }
    assert.equal(PACKAGE_PAYMENT_NOTE.includes('/'), false);
  });

  it('accepts a whole size inside the package bound', () => {
    assert.equal(parsePunchSize('10'), 10);
    assert.equal(parsePunchSize(' 010 '), 10);
    assert.equal(parsePunchSize(String(PACKAGE_SESSIONS_MAX)), PACKAGE_SESSIONS_MAX);
    assert.deepEqual(parsePunchSize(''), { error: 'יש להזין מספר מפגשים' });
    assert.deepEqual(parsePunchSize('0'), { error: 'יש להזין מספר שלם וחיובי' });
    assert.deepEqual(parsePunchSize('1.5'), { error: 'יש להזין מספר שלם וחיובי' });
    assert.deepEqual(parsePunchSize(String(PACKAGE_SESSIONS_MAX + 1)), { error: 'עד 999 מפגשים' });
    assert.equal(punchPair(10, 2)?.remaining, 2);
    assert.equal(punchPair(10, null), null);
    assert.equal(punchPair(null, 2), null);
    assert.equal(punchPair(10, 11), null);
    assert.equal(punchPair(0, 0), null);
  });

  it('reuses one display-only package size and does not guess between two', () => {
    const ten = type('a', 10, 1600);
    const four = type('b', 4, 600);
    const plain = type('c', null, null);
    assert.deepEqual(suggestedPunch([], [ten]), { sessions: 10, priceIls: 1600 });
    assert.equal(formatPackage(10, 1600).includes('10'), true);
    assert.deepEqual(suggestedPunch([], [ten, type('d', 10, 1500)]), { sessions: 10, priceIls: null });
    assert.equal(suggestedPunch([], [ten, four]), null);
    assert.deepEqual(suggestedPunch([{ lesson_type_id: 'a' }], [ten, four]), { sessions: 10, priceIls: 1600 });
    assert.equal(suggestedPunch([{ lesson_type_id: 'a' }, { lesson_type_id: 'b' }], [ten, four]), null);
    assert.equal(suggestedPunch([{ lesson_type_id: 'c' }], [plain, ten]), null);
    assert.deepEqual(suggestedPunch([{ lesson_type_id: null }], [ten]), { sessions: 10, priceIls: 1600 });
    assert.deepEqual(suggestedPunch([{ lesson_type_id: 'missing' }], [ten]), { sessions: 10, priceIls: 1600 });
  });

  it('lists only active cards with 2 or fewer left, fewest first', () => {
    const rows = lowPunchCards([
      { id: 'b', name: 'בני', active: true, punch_size: 10, punch_remaining: 2 },
      { id: 'a', name: 'אבי', active: true, punch_size: 10, punch_remaining: 0 },
      { id: 'c', name: 'גיל', active: true, punch_size: 8, punch_remaining: 3 },
      { id: 'd', name: 'דנה', active: false, punch_size: 8, punch_remaining: 0 },
      { id: 'e', name: '  ', active: true, punch_size: 4, punch_remaining: 1 },
      { id: 'f', name: 'זהר', active: true, punch_size: null, punch_remaining: null },
    ]);
    assert.deepEqual(
      rows.map((row) => [row.studentId, row.remaining, row.name]),
      [
        ['a', 0, 'אבי'],
        ['e', 1, 'ללא שם'],
        ['b', 2, 'בני'],
      ],
    );
  });

  it('maps server errors without asking for a payment method', () => {
    assert.equal(mapPunchError('punch full'), 'הכרטיסייה מלאה.');
    assert.equal(mapPunchError('punch empty'), 'לא נשארו מפגשים להורדה.');
    assert.equal(mapPunchError('invalid punch'), 'מספר המפגשים לא תקין.');
    assert.equal(mapPunchError('only tutors can change lessons'), 'רק מורים יכולים לעדכן כרטיסייה.');
    assert.equal(mapPunchError('student not found'), 'הכרטיסייה לא עודכנה. כדאי לרענן.');
    assert.equal(mapPunchError('boom'), 'העדכון נכשל. נסו שוב.');
    assert.equal(mapPunchError('punch full').includes('Bit'), false);
  });
});

describe('migration 0062', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0062_student_punch.sql', import.meta.url), 'utf8');

  it('adds nullable columns and an RPC without changing policies or deleting rows', () => {
    assert.match(sql, /add column punch_size integer/);
    assert.match(sql, /add column punch_remaining integer/);
    assert.match(sql, /punch_size is null and punch_remaining is null/);
    assert.match(sql, /punch_remaining between 0 and punch_size/);
    assert.match(sql, /create function public\.set_student_punch/);
    assert.match(sql, /security definer/);
    assert.match(sql, /set search_path = ''/);
    assert.match(sql, /revoke all on function public\.set_student_punch\(uuid, text, integer\) from public, anon/);
    assert.match(sql, /grant execute on function public\.set_student_punch\(uuid, text, integer\) to authenticated/);
    assert.doesNotMatch(sql, /create policy|drop policy|alter policy|delete from/i);
    assert.doesNotMatch(sql, /grant update|grant insert|grant delete/i);
  });
});
