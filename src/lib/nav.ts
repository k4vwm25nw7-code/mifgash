// The tab bar's and the menu's destinations for the current viewer; sign-out
// is separate. Import-free so `node --test` can load it.
import type { Href } from 'expo-router';

import type { Role } from './api';
import { ACTION } from './copy.ts';

export type NavLink = { key: string; href: Href; label: string };
// A placeholder for a destination that depends on the role still loading.
export type NavSkeleton = { key: string; skeleton: true };
export type NavEntry = NavLink | NavSkeleton;

type Viewer = { signedIn: boolean; role: Role | null; roleLoading: boolean; isAdmin?: boolean };

// Same rule as public.is_admin(): the admin role, or the independent flag a
// tutor login may also carry.
export function hasAdminAccess(role: Role | null, flag: boolean | null | undefined): boolean {
  return role === 'admin' || flag === true;
}

// Route names in `src/app/(tabs)/`; the icon is an Ionicons base name (the
// bar adds `-outline` for inactive tabs).
export type TabName = 'index' | 'favorites' | 'my-bookings' | 'dashboard' | 'availability' | 'profile';
export type TabIcon = 'search' | 'heart' | 'calendar' | 'grid' | 'time' | 'person-circle';
export type TabLink = { key: TabName; name: TabName; label: string; icon: TabIcon };
export type TabEntry = TabLink | NavSkeleton;

const tab = (name: TabName, label: string, icon: TabIcon): TabLink => ({ key: name, name, label, icon });
const profileTab = tab('profile', 'פרופיל', 'person-circle');

// First tab on the right (RTL): four for students, three for tutors. Until
// the role is known all but the profile are placeholders, so a tutor never
// sees the student tabs flash.
export function tabItems({ signedIn, role, roleLoading }: Viewer): TabEntry[] {
  if (signedIn && roleLoading) {
    return [{ key: 'tab-1', skeleton: true }, { key: 'tab-2', skeleton: true }, { key: 'tab-3', skeleton: true }, profileTab];
  }
  if (signedIn && role === 'tutor') {
    return [tab('dashboard', 'לוח ניהול', 'grid'), tab('availability', 'זמינות', 'time'), profileTab];
  }
  return [
    tab('index', 'חיפוש', 'search'),
    tab('favorites', 'מועדפים', 'heart'),
    tab('my-bookings', 'השיעורים שלי', 'calendar'),
    profileTab,
  ];
}

const link = (href: Href, label: string): NavLink => ({ key: label, href, label });

// Less-used destinations that are not tabs for this viewer. Tutor signup is on the profile tab.
export function navItems({ signedIn, role, roleLoading, isAdmin }: Viewer): NavEntry[] {
  if (!signedIn) return [];
  // Until the role is known no row may claim the viewer is a student.
  if (roleLoading) return [{ key: 'role-1', skeleton: true }, { key: 'role-2', skeleton: true }];
  const admin = hasAdminAccess(role, isAdmin) ? [link('/admin', 'ניהול')] : [];
  if (role === 'tutor') {
    return [
      link('/', ACTION.findPros),
      link('/my-bookings', 'השיעורים שלי'),
      link('/become-tutor', 'הפרופיל המקצועי שלי'),
      ...admin,
    ];
  }
  return admin;
}

// The `/login?next=` target: only paths inside the app, never another origin.
// A repeated query param arrives as an array; its first value is used.
export function internalPath(next: string | string[] | undefined): Href | null {
  const path = Array.isArray(next) ? next[0] : next;
  return path && path.startsWith('/') && !path.startsWith('//') && !path.includes('\\') ? (path as Href) : null;
}

export const SITE_TITLE = 'Leenk – לינק למורים פרטיים';

// The browser tab title: the page's own title, then the site name.
export function documentTitle(page?: string): string {
  const name = page?.trim();
  return name ? `${name} – Leenk` : SITE_TITLE;
}
