/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  cancelAllowedPhrase,
  cancelBeforeLessonPhrase,
  changeTimeQuestion,
  closedChangeNotice,
  groupSlotsByPeriod,
  mapBookingError,
  SLOT_TAKEN_MESSAGE,
  slotCountLabel,
  zonedToUtc,
} from '../../src/lib/domain.ts';

const DAY = '2025-06-15';

describe('groupSlotsByPeriod', () => {
  it('places slots on period boundaries in Israel time', () => {
    const at = (minutes: number) => zonedToUtc(DAY, minutes);
    assert.equal(groupSlotsByPeriod([at(11 * 60 + 59)])[0].period, 'morning');
    assert.equal(groupSlotsByPeriod([at(12 * 60)])[0].period, 'afternoon');
    assert.equal(groupSlotsByPeriod([at(16 * 60 + 59)])[0].period, 'afternoon');
    assert.equal(groupSlotsByPeriod([at(17 * 60)])[0].period, 'evening');
  });

  it('omits empty groups and keeps input order within each group', () => {
    const slots = [zonedToUtc(DAY, 9 * 60), zonedToUtc(DAY, 10 * 60), zonedToUtc(DAY, 18 * 60)];
    assert.deepEqual(
      groupSlotsByPeriod(slots).map((g) => g.period),
      ['morning', 'evening'],
    );
    assert.deepEqual(
      groupSlotsByPeriod(slots)[0].slots.map((s) => s.getTime()),
      [slots[0].getTime(), slots[1].getTime()],
    );
  });
});

describe('cancelBeforeLessonPhrase', () => {
  it('uses the until-start wording when the window is zero hours', () => {
    assert.equal(cancelBeforeLessonPhrase(0), 'אפשר לבטל עד תחילת השיעור');
    assert.equal(cancelBeforeLessonPhrase(0, { reschedule: true }), 'אפשר לבטל או להעביר עד תחילת השיעור');
  });

  it('keeps hour-based copy otherwise', () => {
    assert.equal(cancelBeforeLessonPhrase(24), 'ביטול עד 24 שעות לפני השיעור');
    assert.equal(cancelBeforeLessonPhrase(24, { reschedule: true }), 'ביטול או העברה עד 24 שעות לפני השיעור');
    assert.equal(cancelBeforeLessonPhrase(1), 'ביטול עד שעה לפני השיעור');
  });
});

describe('closedChangeNotice', () => {
  it('never says "1 שעות" or "0 שעות"', () => {
    assert.equal(closedChangeNotice(1), 'ביטול או העברה עד שעה לפני השיעור. לשינוי יש לפנות לבעל המקצוע.');
    assert.equal(closedChangeNotice(0), 'אפשר לבטל או להעביר עד תחילת השיעור. לשינוי יש לפנות לבעל המקצוע.');
    assert.equal(closedChangeNotice(24), 'ביטול או העברה עד 24 שעות לפני השיעור. לשינוי יש לפנות לבעל המקצוע.');
  });
});

describe('changeTimeQuestion', () => {
  it('asks the clearer question and keeps the tutor window', () => {
    assert.equal(changeTimeQuestion(24), 'צריך לבטל או לשנות מועד? אפשר עד 24 שעות לפני השיעור.');
    assert.equal(changeTimeQuestion(1), 'צריך לבטל או לשנות מועד? אפשר עד שעה לפני השיעור.');
    assert.equal(changeTimeQuestion(0), 'צריך לבטל או לשנות מועד? אפשר עד תחילת השיעור.');
  });
});

describe('cancelAllowedPhrase', () => {
  it('uses the neutral allowed-until wording', () => {
    assert.equal(cancelAllowedPhrase(24), 'אפשר לבטל עד 24 שעות לפני השיעור.');
    assert.equal(cancelAllowedPhrase(1), 'אפשר לבטל עד שעה לפני השיעור.');
    assert.equal(cancelAllowedPhrase(0), 'אפשר לבטל עד תחילת השיעור.');
  });
});

describe('mapBookingError', () => {
  it('maps overlap and window errors to Hebrew', () => {
    assert.equal(mapBookingError('slot not available', false), SLOT_TAKEN_MESSAGE);
    assert.equal(mapBookingError('slot not available', true), SLOT_TAKEN_MESSAGE);
    assert.equal(
      mapBookingError('conflicting key value violates exclusion constraint "bookings_no_overlap"', false),
      SLOT_TAKEN_MESSAGE,
    );
    assert.equal(mapBookingError('bookings_no_overlap: conflict', false), SLOT_TAKEN_MESSAGE);
    assert.equal(mapBookingError('cancellation window', true), 'עבר מועד הביטול, ולכן אי אפשר להעביר את השיעור.');
    assert.equal(mapBookingError('other', false), 'ההזמנה נכשלה. נסו שוב.');
    assert.equal(mapBookingError('other', true), 'ההעברה נכשלה. נסו שוב.');
  });

  it('explains that a demo tutor cannot be booked or moved to', () => {
    assert.equal(mapBookingError('demo tutor', false), 'זה פרופיל לדוגמה, אי אפשר להזמין שיעור.');
    assert.equal(mapBookingError('demo tutor', true), 'זה פרופיל לדוגמה, אי אפשר להעביר את השיעור.');
  });
});

describe('slotCountLabel', () => {
  it('uses the singular for one slot', () => {
    assert.equal(slotCountLabel(1), 'מועד אחד');
    assert.equal(slotCountLabel(12), '12 מועדים');
  });
});