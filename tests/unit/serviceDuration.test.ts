/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  computeSlots,
  customServiceStarted,
  jerusalemParts,
  parseCustomService,
  parseServiceMinutes,
  SERVICE_MINUTES_ERROR,
  serviceFormTitle,
  serviceNameError,
  type SlotInput,
} from '../../src/lib/domain.ts';

describe('custom service validation', () => {
  it('names the add option אימון for sport and שיעור otherwise', () => {
    assert.equal(serviceFormTitle('fitness', false), 'הוספת סוג אימון');
    assert.equal(serviceFormTitle('fitness', true), 'עריכת סוג אימון');
    assert.equal(serviceFormTitle('academic', false), 'הוספת סוג שיעור');
    assert.equal(serviceFormTitle('music', false), 'הוספת סוג שיעור');
    assert.equal(serviceFormTitle(undefined, false), 'הוספת סוג שיעור');
    assert.equal(serviceFormTitle(null, true), 'עריכת סוג שיעור');
  });

  it('accepts 10–300 minutes in steps of 5, including lengths off the old 15-minute grid', () => {
    for (const n of [10, 15, 30, 45, 60, 90, 120, 125, 180, 300]) {
      assert.equal(parseServiceMinutes(String(n)), n);
    }
    assert.equal(parseServiceMinutes('060'), 60);
    for (const raw of ['', '9', '11', '12', '0', '301', '305', '60.5', '-10', '1e2']) {
      assert.equal(parseServiceMinutes(raw), null, raw);
    }
  });

  it('requires a name of at most 40 characters and a whole-shekel price, including 0', () => {
    assert.equal(serviceNameError('  '), 'יש לתת שם לשירות');
    assert.equal(serviceNameError(` ${'א'.repeat(40)} `), null);
    assert.equal(serviceNameError('א'.repeat(41)), 'השם יכול להכיל עד 40 תווים');
    assert.deepEqual(parseCustomService({ name: ' אימון בוקר ', minutes: '125', price: '0' }, 100000), {
      name: 'אימון בוקר',
      minutes: 125,
      price: 0,
    });
    assert.deepEqual(parseCustomService({ name: 'שיעור', minutes: '12', price: '50' }, 100000), {
      error: SERVICE_MINUTES_ERROR,
    });
    assert.equal('error' in parseCustomService({ name: 'שיעור', minutes: '60', price: '' }, 100000), true);
    assert.equal('error' in parseCustomService({ name: 'שיעור', minutes: '60', price: '-1' }, 100000), true);
    assert.equal(customServiceStarted({ name: '', minutes: '90', price: '' }), false);
    assert.equal(customServiceStarted({ name: 'א', minutes: '60', price: '' }), true);
    assert.equal(customServiceStarted({ name: '', minutes: '60', price: '0' }), true);
  });
});

describe('computeSlots with a custom duration', () => {
  // Sunday 2027-01-10, Israel is UTC+2. "now" is two days earlier.
  const day = '2027-01-10';
  const base: SlotInput = {
    day,
    now: new Date('2027-01-08T08:00:00Z'),
    lessonMinutes: 120,
    rules: [{ weekday: 0, start_min: 16 * 60, end_min: 20 * 60 }],
    timeOff: [],
    busy: [],
    settings: { buffer_min: 0, horizon_days: 30, min_notice_hours: 0 },
  };
  const local = (input: SlotInput) =>
    computeSlots(input).map((d) => {
      const p = jerusalemParts(d);
      return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
    });

  it('offers a 120-minute lesson only when the whole lesson fits in the window', () => {
    assert.deepEqual(local(base), ['16:00', '16:15', '16:30', '16:45', '17:00', '17:15', '17:30', '17:45', '18:00']);
    assert.deepEqual(local({ ...base, rules: [{ weekday: 0, start_min: 16 * 60, end_min: 18 * 60 }] }), ['16:00']);
    assert.deepEqual(local({ ...base, rules: [{ weekday: 0, start_min: 16 * 60, end_min: 17 * 60 + 45 }] }), []);
  });

  it('blocks the following 120 minutes, and the next start may begin when that range ends', () => {
    const busy = [{ start: '2027-01-10T14:00:00.000Z', end: '2027-01-10T16:00:00.000Z' }]; // 16:00-18:00
    assert.deepEqual(local({ ...base, busy }), ['18:00']);
    const overlapping = [{ start: '2027-01-10T14:00:00.000Z', end: '2027-01-10T16:01:00.000Z' }];
    assert.deepEqual(local({ ...base, busy: overlapping }), []);
  });

  it('uses a 125-minute length that is not on the old 15-minute list', () => {
    assert.deepEqual(local({ ...base, lessonMinutes: 125 }), [
      '16:00',
      '16:15',
      '16:30',
      '16:45',
      '17:00',
      '17:15',
      '17:30',
      '17:45',
    ]);
    // 16:00-18:05 taken. 18:00 would end at 20:05, past 20:00.
    const busy = [{ start: '2027-01-10T14:00:00.000Z', end: '2027-01-10T16:05:00.000Z' }];
    assert.deepEqual(local({ ...base, lessonMinutes: 125, busy }), []);
  });

  it('lets a 10-minute lesson leave the next 15-minute start free', () => {
    const busy = [{ start: '2027-01-10T14:00:00.000Z', end: '2027-01-10T14:10:00.000Z' }];
    const slots = local({ ...base, lessonMinutes: 10, busy });
    assert.equal(slots[0], '16:15');
    assert.equal(slots.at(-1), '19:45');
  });
});

describe('migration 0058', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0058_custom_lesson_minutes.sql', import.meta.url), 'utf8');

  it('relaxes lesson_types.minutes to 10–300 step 5 and does not touch policies', () => {
    assert.match(sql, /drop constraint lesson_types_minutes_check/);
    assert.match(sql, /check \(minutes between 10 and 300 and minutes % 5 = 0\)/);
    assert.doesNotMatch(sql, /policy|grant|revoke|delete from/i);
  });
});
