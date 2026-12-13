/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  INVALID_DATE_INPUT,
  displayToIso,
  isoToDisplay,
  maskDateInput,
  maskedToValue,
  webDateValue,
} from '../../src/lib/dateInput.ts';
import { parseDay } from '../../src/lib/domain.ts';

describe('isoToDisplay', () => {
  it('formats a valid ISO day', () => {
    assert.equal(isoToDisplay('2027-01-05'), '05/01/2027');
  });

  it('returns empty for partial or invalid ISO', () => {
    assert.equal(isoToDisplay(''), '');
    assert.equal(isoToDisplay('2027-01'), '');
    assert.equal(isoToDisplay('bad'), '');
  });
});

describe('displayToIso', () => {
  it('accepts valid calendar dates', () => {
    assert.equal(displayToIso('05/01/2027'), '2027-01-05');
    assert.equal(displayToIso('29/02/2024'), '2024-02-29');
  });

  it('rejects invalid day and month', () => {
    assert.equal(displayToIso('31/02/2027'), null);
    assert.equal(displayToIso('00/01/2027'), null);
    assert.equal(displayToIso('15/13/2027'), null);
    assert.equal(displayToIso('32/01/2027'), null);
  });

  it('rejects partial or malformed input', () => {
    assert.equal(displayToIso(''), null);
    assert.equal(displayToIso('05/01'), null);
    assert.equal(displayToIso('5/1/2027'), null);
  });
});

describe('maskDateInput', () => {
  it('inserts slashes as digits are typed', () => {
    assert.equal(maskDateInput('0'), '0');
    assert.equal(maskDateInput('05'), '05');
    assert.equal(maskDateInput('051'), '05/1');
    assert.equal(maskDateInput('0512'), '05/12');
    assert.equal(maskDateInput('05122027'), '05/12/2027');
  });

  it('strips non-digits and caps length', () => {
    assert.equal(maskDateInput('05/12/2027'), '05/12/2027');
    assert.equal(maskDateInput('05-12-2027-extra'), '05/12/2027');
  });
});
describe('maskedToValue', () => {
  it('returns the ISO day for a complete valid date', () => {
    assert.equal(maskedToValue('05/12/2027'), '2027-12-05');
  });

  it('returns empty only for an empty field', () => {
    assert.equal(maskedToValue(''), '');
  });

  it('returns a marker that parseDay rejects for partial or invalid input', () => {
    assert.equal(maskedToValue('05/1'), INVALID_DATE_INPUT);
    assert.equal(maskedToValue('31/02/2027'), INVALID_DATE_INPUT);
    assert.equal(parseDay(maskedToValue('05/12/202')), null);
  });
});

describe('webDateValue', () => {
  it('passes the browser value through when the input is not bad', () => {
    assert.equal(webDateValue('2027-12-05', false), '2027-12-05');
    assert.equal(webDateValue('', false), '');
    assert.equal(webDateValue('', undefined), '');
  });

  it('returns the marker when the input is partly filled', () => {
    assert.equal(webDateValue('', true), INVALID_DATE_INPUT);
  });
});
