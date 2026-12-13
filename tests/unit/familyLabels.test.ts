import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { inviteTitle, memberDisplay } from '../../src/lib/familyLabels.ts';

const profiles = [
  { id: 'p1', name: 'נועה' },
  { id: 'p2', name: 'איתי' },
];

describe('memberDisplay', () => {
  it('shows a named parent with the role line', () => {
    assert.deepEqual(memberDisplay({ name: 'דנה', role: 'parent', student_profile_id: null }, profiles), {
      title: 'דנה',
      subtitle: 'הורה',
    });
  });

  it('shows a named child with its student profile in the role line', () => {
    assert.deepEqual(memberDisplay({ name: 'נועי', role: 'child', student_profile_id: 'p1' }, profiles), {
      title: 'נועי',
      subtitle: 'תלמיד/ה: נועה',
    });
  });

  it('falls back to the role for an unnamed parent without repeating it', () => {
    assert.deepEqual(memberDisplay({ name: '', role: 'parent', student_profile_id: null }, profiles), {
      title: 'הורה',
      subtitle: null,
    });
  });

  it('treats a blank name as unnamed', () => {
    assert.equal(memberDisplay({ name: '   ', role: 'parent', student_profile_id: null }, profiles).title, 'הורה');
  });

  it("falls back to an unnamed child's student profile name", () => {
    assert.deepEqual(memberDisplay({ name: '', role: 'child', student_profile_id: 'p2' }, profiles), {
      title: 'איתי',
      subtitle: 'תלמיד/ה',
    });
  });

  it('falls back to the role for an unnamed child whose profile is not visible', () => {
    assert.deepEqual(memberDisplay({ name: '', role: 'child', student_profile_id: 'p9' }, profiles), {
      title: 'תלמיד/ה',
      subtitle: null,
    });
  });
});

describe('inviteTitle', () => {
  it('names the inviter when known', () => {
    assert.equal(inviteTitle('אמא'), 'אמא מזמין/ה אותך למשפחה');
  });

  it('uses a sentence without a name when the inviter is unnamed', () => {
    assert.equal(inviteTitle(''), 'הוזמנת להצטרף למשפחה');
    assert.equal(inviteTitle(null), 'הוזמנת להצטרף למשפחה');
    assert.equal(inviteTitle('  '), 'הוזמנת להצטרף למשפחה');
  });
});
