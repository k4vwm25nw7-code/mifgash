import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  bookLoginNext,
  browseLoginNext,
  hasAdminAccess,
  internalPath,
  navItems,
  tabItems,
  type NavEntry,
  type TabEntry,
} from '../../src/lib/nav.ts';

const labels = (items: (NavEntry | TabEntry)[]) => items.map((i) => ('label' in i ? i.label : 'skeleton'));

const signedOut = { signedIn: false, role: null, roleLoading: false };
const loading = { signedIn: true, role: null, roleLoading: true };
const as = (role: 'student' | 'tutor' | 'admin' | null) => ({ signedIn: true, role, roleLoading: false });

describe('tabItems', () => {
  const studentTabs = ['חיפוש', 'מועדפים', 'השיעורים שלי', 'פרופיל'];

  it('shows the student tabs when signed out', () => {
    assert.deepEqual(labels(tabItems(signedOut)), studentTabs);
  });

  it('shows the student tabs for students, admins and a failed lookup', () => {
    for (const role of ['student', 'admin', null] as const) assert.deepEqual(labels(tabItems(as(role))), studentTabs);
  });

  it('shows the tutor tabs for tutors', () => {
    assert.deepEqual(labels(tabItems(as('tutor'))), ['לוח ניהול', 'זמינות', 'פרופיל']);
  });

  it('shows placeholders, not student tabs, while the role loads', () => {
    assert.deepEqual(labels(tabItems(loading)), ['skeleton', 'skeleton', 'skeleton', 'פרופיל']);
  });

  it('names real tab routes', () => {
    const names = [signedOut, loading, as('student'), as('tutor')].flatMap((v) =>
      tabItems(v).flatMap((t) => ('name' in t ? [t.name] : [])),
    );
    assert.deepEqual([...new Set(names)].sort(), ['availability', 'dashboard', 'favorites', 'index', 'my-bookings', 'profile']);
  });

  it('gives every cell a unique key', () => {
    for (const v of [signedOut, loading, as('student'), as('tutor')]) {
      const keys = tabItems(v).map((t) => t.key);
      assert.equal(new Set(keys).size, keys.length);
    }
  });
});

describe('navItems', () => {
  it('shows no menu rows when signed out', () => {
    assert.deepEqual(labels(navItems(signedOut)), []);
  });

  it('shows skeleton rows instead of student items while the role loads', () => {
    const items = navItems(loading);
    assert.deepEqual(labels(items), ['skeleton', 'skeleton']);
  });

  it('shows no student menu rows on the profile tab', () => {
    assert.deepEqual(labels(navItems(as('student'))), []);
    assert.deepEqual(labels(navItems(as(null))), []);
  });

  it('gives tutors search and their lessons, which are not tabs for them', () => {
    assert.deepEqual(labels(navItems(as('tutor'))), ['חיפוש בעלי מקצוע', 'השיעורים שלי', 'הפרופיל המקצועי שלי']);
  });

  it('shows the admin page for admins', () => {
    assert.deepEqual(labels(navItems(as('admin'))), ['ניהול']);
  });

  it('keeps the tutor menu and tabs and adds the admin page for a tutor with the admin flag', () => {
    const tutorAdmin = { ...as('tutor'), isAdmin: true };
    assert.deepEqual(labels(navItems(tutorAdmin)), [
      'חיפוש בעלי מקצוע',
      'השיעורים שלי',
      'הפרופיל המקצועי שלי',
      'ניהול',
    ]);
    assert.deepEqual(labels(tabItems(tutorAdmin)), labels(tabItems(as('tutor'))));
    assert.deepEqual(labels(navItems({ ...as('student'), isAdmin: true })), ['ניהול']);
    assert.deepEqual(labels(navItems({ ...as('tutor'), isAdmin: false })), labels(navItems(as('tutor'))));
  });

  it('never repeats a tab in the menu', () => {
    for (const v of [signedOut, as('student'), as('tutor'), as('admin')]) {
      const tabs = labels(tabItems(v));
      assert.ok(labels(navItems(v)).every((l) => !tabs.includes(l)));
    }
  });

  it('gives skeleton rows unique keys', () => {
    const keys = navItems(loading).map((i) => i.key);
    assert.equal(new Set(keys).size, keys.length);
  });
});

describe('internalPath', () => {
  it('accepts paths inside the app', () => {
    assert.equal(internalPath('/my-bookings'), '/my-bookings');
    assert.equal(internalPath('/tutor?id=1'), '/tutor?id=1');
    assert.equal(internalPath('/weekly-summary'), '/weekly-summary');
    assert.equal(internalPath('  /my-bookings  '), '/my-bookings');
    assert.equal(
      internalPath('/book?type=abc&start=2026-06-15T10%3A00%3A00.000Z'),
      '/book?type=abc&start=2026-06-15T10%3A00%3A00.000Z',
    );
  });

  it('refuses other origins and missing values', () => {
    assert.equal(internalPath(undefined), null);
    assert.equal(internalPath(''), null);
    assert.equal(internalPath('https://evil.example'), null);
    assert.equal(internalPath('//evil.example'), null);
    assert.equal(internalPath('/\\evil.example'), null);
    assert.equal(internalPath('/%2f%2fevil.example'), null);
    assert.equal(internalPath('/%5Cevil.example'), null);
    assert.equal(internalPath('/foo\n/evil.example'), null);
    assert.equal(internalPath('/\uFF0Fevil.example'), null);
    assert.equal(internalPath('javascript:alert(1)'), null);
  });

  it('keeps the booking slot and the search link for the return trip', () => {
    assert.equal(bookLoginNext(undefined, undefined), '/book');
    assert.equal(
      bookLoginNext('type-1', '2026-06-15T10:00:00.000Z'),
      '/book?type=type-1&start=2026-06-15T10%3A00%3A00.000Z',
    );
    assert.equal(browseLoginNext('music', 'online,at_home'), '/?c=music&mode=online%2Cat_home');
    assert.equal(browseLoginNext('https://evil.example', undefined), '/');
    assert.equal(browseLoginNext(undefined, undefined), '/');
  });

  it('uses the first value of a repeated param', () => {
    assert.equal(internalPath(['/my-bookings', '//evil.example']), '/my-bookings');
    assert.equal(internalPath(['//evil.example', '/my-bookings']), null);
    assert.equal(internalPath([]), null);
  });
});

describe('hasAdminAccess', () => {
  it('matches is_admin(): the admin role or the flag', () => {
    assert.equal(hasAdminAccess('admin', false), true);
    assert.equal(hasAdminAccess('admin', null), true);
    assert.equal(hasAdminAccess('tutor', true), true);
    assert.equal(hasAdminAccess('student', true), true);
    assert.equal(hasAdminAccess('tutor', false), false);
    assert.equal(hasAdminAccess('tutor', null), false);
    assert.equal(hasAdminAccess(null, undefined), false);
  });
});
