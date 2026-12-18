import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const source = readFileSync(join(import.meta.dirname, '..', '..', 'src/app/(tabs)/dashboard.tsx'), 'utf8');

describe('tutor dashboard section order', () => {
  it('puts the month panel under the pending requests and the weekly summary under the calendar', () => {
    const markers = [
      'ממתינות לאישור',
      "router.push('/availability')",
      '<MonthStats',
      '<LessonReminder',
      'title="מחר"',
      '<WeekCalendar',
      'title="הסיכום השבועי"',
      "router.push('/weekly-summary')",
    ];
    let from = 0;
    for (const marker of markers) {
      const at = source.indexOf(marker, from);
      assert.ok(at > from, `expected ${marker} after the previous section`);
      from = at + marker.length;
    }
    assert.equal(source.includes('הקבועים שלי'), false);
    assert.equal(source.includes('הקישור לפרופיל שלי'), false);
  });
});
