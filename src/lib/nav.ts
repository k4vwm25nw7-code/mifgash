// The menu's destinations for the current viewer; sign-out is separate.
// Import-free (types only) so `node --test` can load it.
import type { Href } from 'expo-router';

import type { Role } from './api';

export type NavLink = { key: string; href: Href; label: string };
// A placeholder row for a destination that depends on the role still loading.
export type NavSkeleton = { key: string; skeleton: true };
export type NavEntry = NavLink | NavSkeleton;

const link = (href: Href, label: string): NavLink => ({ key: label, href, label });

export function navItems({ signedIn, role, roleLoading }: {
  signedIn: boolean;
  role: Role | null;
  roleLoading: boolean;
}): NavEntry[] {
  if (!signedIn) return [link('/', 'מורים'), link('/login', 'התחברות')];
  const common = [link('/', 'מורים'), link('/my-bookings', 'השיעורים שלי')];
  // Until the role is known no row may claim the viewer is a student.
  if (roleLoading) return [...common, { key: 'role-1', skeleton: true }, { key: 'role-2', skeleton: true }];
  return [
    ...common,
    ...(role === 'tutor' ? [link('/dashboard', 'לוח מורה'), link('/availability', 'זמינות')] : []),
    ...(role === 'admin' ? [link('/admin', 'ניהול')] : []),
    link('/become-tutor', role === 'tutor' ? 'הפרופיל שלי' : 'הצטרפות כמורה'),
  ];
}
