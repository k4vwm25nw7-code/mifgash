// Labels for family members and invites. Uses only names the viewer can
// already see (member names, visible student profiles, the invite's inviter
// name); never falls back to emails. Import-free aside from domain, so
// `node --test` can load it.

import { ANONYMOUS_STUDENT_NAME } from './domain.ts';

type Member = { name: string; role: 'parent' | 'child'; student_profile_id: string | null };
type Profile = { id: string; name: string };

const PARENT = 'הורה';
const STUDENT = 'תלמיד';

// ANONYMOUS_STUDENT_NAME is the stored placeholder for an unnamed student profile.
const shown = (name: string) => ([ANONYMOUS_STUDENT_NAME, 'ללא שם'].includes(name.trim()) ? 'ללא שם' : name);

// The member's display name and the muted role line under it. An unnamed
// member is shown by role (or a child by its student profile name), and the
// role line is dropped or shortened so it never repeats the name.
export function memberDisplay(member: Member, profiles: readonly Profile[]): { title: string; subtitle: string | null } {
  const name = member.name.trim();
  if (member.role === 'parent') return name ? { title: name, subtitle: PARENT } : { title: PARENT, subtitle: null };
  const profile = profiles.find((p) => p.id === member.student_profile_id);
  if (name) return { title: name, subtitle: profile ? `${STUDENT}: ${shown(profile.name)}` : STUDENT };
  return profile ? { title: shown(profile.name), subtitle: STUDENT } : { title: STUDENT, subtitle: null };
}

export function inviteTitle(inviterName: string | null | undefined): string {
  const name = inviterName?.trim();
  return name ? `הזמנה מאת ${name} להצטרף למשפחה` : 'הוזמנת להצטרף למשפחה';
}
