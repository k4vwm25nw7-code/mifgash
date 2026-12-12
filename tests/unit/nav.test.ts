import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { navItems, type NavEntry } from '../../src/lib/nav.ts';

const labels = (items: NavEntry[]) => items.map((i) => ('label' in i ? i.label : 'skeleton'));

describe('navItems', () => {
  it('shows browse and sign-in when signed out', () => {
    assert.deepEqual(labels(navItems({ signedIn: false, role: null, roleLoading: false })), ['מורים', 'התחברות']);
  });

  it('shows skeleton rows instead of student items while the role loads', () => {
    const items = navItems({ signedIn: true, role: null, roleLoading: true });
    assert.deepEqual(labels(items), ['מורים', 'השיעורים שלי', 'skeleton', 'skeleton']);
    assert.ok(!labels(items).includes('הצטרפות כמורה'));
  });

  it('shows student items once the role is known', () => {
    assert.deepEqual(labels(navItems({ signedIn: true, role: 'student', roleLoading: false })), [
      'מורים',
      'השיעורים שלי',
      'הצטרפות כמורה',
    ]);
  });

  it('shows tutor items for tutors', () => {
    assert.deepEqual(labels(navItems({ signedIn: true, role: 'tutor', roleLoading: false })), [
      'מורים',
      'השיעורים שלי',
      'לוח מורה',
      'זמינות',
      'הפרופיל שלי',
    ]);
  });

  it('shows the admin page for admins', () => {
    assert.ok(labels(navItems({ signedIn: true, role: 'admin', roleLoading: false })).includes('ניהול'));
  });

  it('falls back to student items when the lookup failed', () => {
    assert.ok(labels(navItems({ signedIn: true, role: null, roleLoading: false })).includes('הצטרפות כמורה'));
  });

  it('gives skeleton rows unique keys', () => {
    const keys = navItems({ signedIn: true, role: null, roleLoading: true }).map((i) => i.key);
    assert.equal(new Set(keys).size, keys.length);
  });
});
