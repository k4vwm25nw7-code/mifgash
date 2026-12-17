/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  bookingRulesSummary,
  daysOffSummary,
  initialOpenSections,
  lessonTypesSummary,
  toggleSection,
  weeklyHoursSummary,
} from '../../src/lib/availabilitySummary.ts';

const range = (from: string, to: string) => `⁦${from}–${to}⁩`;
const rule = (weekday: number, start_min: number, end_min: number) => ({ weekday, start_min, end_min });

describe('weekly hours summary', () => {
  it('says there are no hours', () => {
    assert.equal(weeklyHoursSummary([]), 'אין שעות פעילות');
  });

  it('groups Sunday to Thursday and names the closed weekend', () => {
    const rules = [0, 1, 2, 3, 4].map((d) => rule(d, 360, 1260));
    assert.equal(weeklyHoursSummary(rules), `א׳–ה׳ ${range('06:00', '21:00')} · שישי ושבת סגור`);
  });

  it('keeps days with different hours apart and sorts ranges', () => {
    const rules = [rule(5, 480, 840), rule(0, 960, 1200), rule(0, 480, 720), rule(1, 480, 720), rule(1, 960, 1200), rule(6, 1140, 1320)];
    assert.equal(
      weeklyHoursSummary(rules),
      `א׳–ב׳ ${range('08:00', '12:00')}, ${range('16:00', '20:00')} · ו׳ ${range('08:00', '14:00')} · ש׳ ${range('19:00', '22:00')} · סגור ב-ג׳, ד׳, ה׳`,
    );
  });

  it('names a single closed day and leaves out closed when every day is open', () => {
    const six = [0, 1, 2, 3, 4, 5].map((d) => rule(d, 960, 1200));
    assert.equal(weeklyHoursSummary(six), `א׳–ו׳ ${range('16:00', '20:00')} · שבת סגור`);
    assert.equal(weeklyHoursSummary([...six, rule(6, 960, 1200)]), `א׳–ש׳ ${range('16:00', '20:00')}`);
  });

  it('does not join days with the same hours across a closed day', () => {
    assert.equal(
      weeklyHoursSummary([rule(0, 960, 1200), rule(2, 960, 1200)]),
      `א׳ ${range('16:00', '20:00')} · ג׳ ${range('16:00', '20:00')} · סגור ב-ב׳, ד׳, ה׳, ו׳, ש׳`,
    );
  });
});

describe('lesson types summary', () => {
  const t = (name: string, minutes: number, price_ils: number) => ({ name, minutes, price_ils });
  it('counts the types and gives the main service price, not an intro call', () => {
    assert.equal(lessonTypesSummary([]), 'אין עדיין סוגי שיעורים');
    assert.equal(lessonTypesSummary([t('שיעור', 60, 150)]), 'סוג אחד · ₪150 ל-60 דק׳');
    assert.equal(lessonTypesSummary([t('שיחת היכרות', 30, 0)]), 'סוג אחד · חינם');
    assert.equal(
      lessonTypesSummary([t('אימון אישי', 60, 190), t('אימון זוגי', 60, 250), t('שיחת היכרות', 30, 50)]),
      '3 סוגים · ₪190 ל-60 דק׳',
    );
    assert.equal(lessonTypesSummary([t('אימון', 60, 180), t('שיחת היכרות', 30, 0)]), '2 סוגים · ₪180 ל-60 דק׳');
  });
});

describe('days off summary', () => {
  it('counts every listed day', () => {
    assert.equal(daysOffSummary([]), 'אין ימי חופש');
    assert.equal(daysOffSummary([{ first_day: '2030-03-05', last_day: '2030-03-05' }]), 'יום חופש אחד');
    assert.equal(
      daysOffSummary([
        { first_day: '2030-03-05', last_day: '2030-03-07' },
        { first_day: '2030-12-31', last_day: '2031-01-01' },
      ]),
      '5 ימי חופש',
    );
  });
});

describe('booking rules summary', () => {
  it('names the approval mode, the horizon and the cancel window', () => {
    assert.equal(
      bookingRulesSummary({ auto_confirm: false, horizon_days: 30, cancel_window_hours: 24 }),
      'אישור ידני · עד 30 ימים מראש · ביטול עד 24 שעות לפני',
    );
    assert.equal(
      bookingRulesSummary({ auto_confirm: true, horizon_days: 1, cancel_window_hours: 1 }),
      'אישור אוטומטי · עד יום מראש · ביטול עד שעה לפני',
    );
    assert.equal(
      bookingRulesSummary({ auto_confirm: true, horizon_days: 14, cancel_window_hours: 0 }),
      'אישור אוטומטי · עד 14 ימים מראש · ביטול עד תחילת השיעור',
    );
  });
});

describe('open sections', () => {
  const full = { rules: [1], lessonTypes: [1] };

  it('starts collapsed when hours and lesson types exist', () => {
    assert.deepEqual([...initialOpenSections(full, undefined)], []);
  });

  it('opens empty hours and lesson types', () => {
    assert.deepEqual([...initialOpenSections({ rules: [], lessonTypes: [] }, undefined)].sort(), ['hours', 'types']);
  });

  it('opens the sections a deep link names and ignores unknown names', () => {
    assert.deepEqual([...initialOpenSections(full, 'off')], ['off']);
    assert.deepEqual([...initialOpenSections(full, 'rules,nope,types')].sort(), ['rules', 'types']);
    assert.deepEqual([...initialOpenSections(full, ['hours', 'off'])].sort(), ['hours', 'off']);
  });

  it('toggles one section without touching the others', () => {
    const open = new Set(['hours'] as const);
    assert.deepEqual([...toggleSection(open, 'types')].sort(), ['hours', 'types']);
    assert.deepEqual([...toggleSection(open, 'hours')], []);
    assert.deepEqual([...open], ['hours']);
  });
});
