import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { movedToLabel } from '../../src/lib/movedTo.ts';

const LRI = '⁦';
const PDI = '⁩';

describe('movedToLabel', () => {
  it('names the day and time of the new lesson', () => {
    assert.equal(
      movedToLabel({ day: 'יום שלישי 15/12', timeRange: `${LRI}16:00–17:00${PDI}` }),
      `הועבר ליום שלישי 15/12 · ${LRI}16:00–17:00${PDI}`,
    );
  });

  it('falls back to the generic wording when the new lesson is unknown', () => {
    assert.equal(movedToLabel(undefined), 'הועבר למועד אחר');
  });

  it('keeps the time range inside its LTR isolate at the end of the Hebrew text', () => {
    const label = movedToLabel({ day: 'יום ראשון 3/1', timeRange: `${LRI}09:15–10:00${PDI}` });
    assert.ok(label.endsWith(`${LRI}09:15–10:00${PDI}`));
    assert.equal(label.split(LRI).length, 2);
    assert.equal(label.split(PDI).length, 2);
  });
});
