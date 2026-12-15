import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  activeFilterCount,
  asksGender,
  GENDER_LABELS,
  hasActiveFilters,
  hasGenderFilter,
  TUTOR_GENDERS,
  tutorQueryFilters,
} from '../../src/lib/domain.ts';

describe('gender filter', () => {
  it('is offered for fitness only among the current categories', () => {
    assert.equal(hasGenderFilter('fitness'), true);
    assert.equal(hasGenderFilter('academic'), false);
    assert.equal(hasGenderFilter('music'), false);
    assert.equal(hasGenderFilter(undefined), false);
    assert.equal(hasGenderFilter(null), false);
  });

  it('filters by gender equality within fitness', () => {
    const clauses = tutorQueryFilters({ domain: 'fitness', gender: 'women' });
    assert.deepEqual(clauses.at(-1), { column: 'gender', operator: 'eq', value: 'women' });
    assert.equal(clauses.length, 2);
  });

  it('ignores a gender outside a category that offers it', () => {
    assert.deepEqual(tutorQueryFilters({ gender: 'men' }), []);
    assert.equal(
      tutorQueryFilters({ domain: 'music', gender: 'men' }).some((f) => 'column' in f && f.column === 'gender'),
      false,
    );
  });

  it('counts as one active filter', () => {
    assert.equal(hasActiveFilters({ gender: 'men' }), true);
    assert.equal(activeFilterCount({ domain: 'fitness', gender: 'women' }), 2);
  });

  it('asks a pro for gender only with a subject from such a category', () => {
    assert.equal(asksGender(['יוגה']), true);
    assert.equal(asksGender(['מתמטיקה', 'יוגה']), true);
    assert.equal(asksGender(['מתמטיקה', 'גיטרה']), false);
    assert.equal(asksGender([]), false);
  });

  it('labels each value in Hebrew without slash forms', () => {
    assert.deepEqual(TUTOR_GENDERS, ['women', 'men']);
    for (const g of TUTOR_GENDERS) assert.doesNotMatch(GENDER_LABELS[g], /\//);
  });
});
