import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { CALENDAR_HOUR_LINE, CALENDAR_HOUR_MIN, calendarHourHeight, MIN_TOUCH } from '../../src/lib/a11y.ts';

const root = join(import.meta.dirname, '..', '..');

describe('touch and type scale', () => {
  it('keeps a 44px minimum touch target', () => {
    assert.equal(MIN_TOUCH, 44);
  });

  it('grows the week-grid hour row with the font scale without shrinking it', () => {
    assert.equal(calendarHourHeight(1), CALENDAR_HOUR_MIN);
    assert.equal(calendarHourHeight(0.5), CALENDAR_HOUR_MIN);
    assert.equal(calendarHourHeight(2), CALENDAR_HOUR_LINE * 2);
    assert.ok(calendarHourHeight(2) >= CALENDAR_HOUR_LINE * 2);
    assert.equal(calendarHourHeight(4), Math.round(CALENDAR_HOUR_LINE * 2.5));
  });
});

describe('screen-reader chrome', () => {
  it('hides placeholder blocks from assistive tech', () => {
    const source = readFileSync(join(root, 'src/components/Skeleton.tsx'), 'utf8');
    assert.match(source, /accessibilityElementsHidden/);
    assert.match(source, /importantForAccessibility="no-hide-descendants"/);
  });

  it('lets button labels wrap instead of clipping them to one line', () => {
    const source = readFileSync(join(root, 'src/components/Button.tsx'), 'utf8');
    assert.doesNotMatch(source, /numberOfLines/);
  });

  it('points the shell back control toward the RTL start edge', () => {
    const shell = readFileSync(join(root, 'src/components/ScreenShell.tsx'), 'utf8');
    const icon = readFileSync(join(root, 'src/components/Icon.tsx'), 'utf8');
    assert.match(shell, /<BackChevron /);
    // chevron-back points left; mirrored, it points right, the RTL start edge.
    assert.match(icon, /BackChevron[\s\S]*chevron-back[\s\S]*scaleX: -1/);
  });

  it('names each segment and each chip', () => {
    const segmented = readFileSync(join(root, 'src/components/Segmented.tsx'), 'utf8');
    const chip = readFileSync(join(root, 'src/components/Chip.tsx'), 'utf8');
    assert.match(segmented, /accessibilityLabel=\{option\.label\}/);
    assert.match(chip, /accessibilityLabel=\{label\}/);
  });
});
