/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { displayToIso, isoToDisplay, maskDateInput } from '../../src/lib/dateInput.ts';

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