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

// Where back goes from a screen in the profile menu opened with no history:
// a pro returns to the profile tab; null keeps the default back to search.
export function menuBackFallback(role: Role | null): '/profile' | null {
  return role === 'tutor' ? '/profile' : null;
}

// The `/login?next=` target: only paths inside the app, never another origin.
// A repeated query param arrives as an array; its first value is used.
const CONTROL_CHARS = /[\u0000-\u001F\u007F\u2028\u2029]/;
// Slashes and backslashes that some URL parsers fold into "/" or "\".
const UNICODE_SLASH = /[\u2044\u2215\u2216\u29F5\u29F8\uFE68\uFF0F\uFF3C]/;

function isSafeInternal(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return false;
  if (CONTROL_CHARS.test(path) || UNICODE_SLASH.test(path) || /\s/.test(path)) return false;
  const pathname = path.split('?')[0] ?? path;
  // Encoded slash or backslash in the path can decode into "//host".
  if (/%(?:2f|5c|00|09|0a|0d)/i.test(pathname)) return false;
  return true;
}

export function internalPath(next: string | string[] | undefined): string | null {
  const raw = Array.isArray(next) ? next[0] : next;
  if (typeof raw !== 'string') return null;
  const path = raw.trim();
  if (!isSafeInternal(path)) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return null;
  }
  if (!isSafeInternal(decoded)) return null;
  return path;
}

function oneParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && raw.length > 0 ? raw : undefined;
}

// Search after sign-in: only the category and location from the link.
export function browseLoginNext(c: string | string[] | undefined, mode: string | string[] | undefined): string {
  const params = new URLSearchParams();
  const domain = oneParam(c);
  const location = oneParam(mode);
  if (domain && /^[a-z]{1,32}$/.test(domain)) params.set('c', domain);
  if (location && /^[a-z_,]{1,64}$/.test(location)) params.set('mode', location);
  const query = params.toString();
  const path = query ? `/?${query}` : '/';
  return internalPath(path) ?? '/';
}

// The booking screen, including the slot, so OTP returns to the same request.
export function bookLoginNext(type: string | undefined, start: string | undefined): string {
  if (!type || !start) return '/book';
  const path = `/book?type=${encodeURIComponent(type)}&start=${encodeURIComponent(start)}`;
  return internalPath(path) ?? '/book';
}

export const SITE_TITLE = 'Leenk – לינק למורים פרטיים';

// The browser tab title: the page's own title, then the site name.
export function documentTitle(page?: string): string {
  const name = page?.trim();
  return name ? `${name} – Leenk` : SITE_TITLE;
}
