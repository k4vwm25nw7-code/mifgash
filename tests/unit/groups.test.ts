import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  avatarCleanupOnFailedSave,
  inList,
  LEVELS,
  MUSIC_LEVELS,
  MUSIC_SUBJECTS,
  replaceGroup,
  SUBJECTS,
  valuesIn,
} from '../../src/lib/domain.ts';

describe('inList', () => {
  it('matches only listed values', () => {
    assert.equal(inList(SUBJECTS, 'מתמטיקה'), true);
    assert.equal(inList(SUBJECTS, 'גיטרה'), false);
    assert.equal(inList(MUSIC_SUBJECTS, undefined), false);
  });
});

describe('valuesIn / replaceGroup', () => {
  const subjects = ['מתמטיקה', 'גיטרה', 'אנגלית'];

  it('keeps only one group, in the stored order', () => {
    assert.deepEqual(valuesIn(subjects, SUBJECTS), ['מתמטיקה', 'אנגלית']);
    assert.deepEqual(valuesIn(subjects, MUSIC_SUBJECTS), ['גיטרה']);
  });

  it('replaces one group and leaves the other domain in place', () => {
    assert.deepEqual(replaceGroup(subjects, MUSIC_SUBJECTS, ['פסנתר']), ['מתמטיקה', 'אנגלית', 'פסנתר']);
    assert.deepEqual(replaceGroup(['בגרויות', 'מתחילים'], LEVELS, []), ['מתחילים']);
    assert.deepEqual(replaceGroup([], MUSIC_LEVELS, ['מתקדמים']), ['מתקדמים']);
  });
});

describe('avatarCleanupOnFailedSave', () => {
  it('removes a first upload whose photo_url was not saved', () => {
    assert.equal(avatarCleanupOnFailedSave(null), true);
  });

  it('keeps the object when an earlier photo still points at it', () => {
    assert.equal(
      avatarCleanupOnFailedSave('https://splafkvueovbfavyllfd.supabase.co/storage/v1/object/public/avatars/x/avatar.jpg?v=a1'),
      false,
    );
  });
});
