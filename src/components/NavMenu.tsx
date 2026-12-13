import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Role } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { navItems, type NavLink } from '@/lib/nav';

import { BottomSheet } from './BottomSheet';
import { LegalLinks } from './LegalPage';
import { PressableScale } from './PressableScale';
import { Skeleton, useShimmer } from './Skeleton';
import { colors, fonts, radius, space, type } from './theme';

// Stand in for the role-dependent rows until the role is known; one clock
// keeps their highlights together.
function SkeletonRows({ count }: { count: number }) {
  const shimmer = useShimmer();
  return (
    <View role="progressbar" aria-label="טוענים את התפריט" style={styles.list}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton shimmer={shimmer} style={styles.skeletonLabel} />
        </View>
      ))}
    </View>
  );
}

const FAMILY_LINK: NavLink = { key: 'family', href: '/family', label: 'המשפחה' };

// Signed-in non-tutors reach lessons from a tab, so the menu adds המשפחה explicitly.
function withFamily(links: NavLink[], role: Role | null) {
  const out = links.flatMap((item) => (item.href === '/my-bookings' ? [item, FAMILY_LINK] : [item]));
  if (role !== 'tutor' && !out.some((item) => item.href === '/family')) out.unshift(FAMILY_LINK);
  return out;
}

// Round menu button in every screen's hero; opens the app's destinations in a sheet.
export function NavMenu() {
  const [open, setOpen] = useState(false);
  const { session, role, roleLoading, signOut } = useAuth();
  const items = navItems({ signedIn: !!session, role, roleLoading });
  const navLinks = items.filter((item): item is NavLink => !('skeleton' in item));
  const skeletons = items.length - navLinks.length;
  const links = session && !roleLoading ? withFamily(navLinks, role) : navLinks;
  const go = (action: () => void) => {
    setOpen(false);
    action();
  };
  return (
    <>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="תפריט"
        onPress={() => setOpen(true)}
        style={styles.button}>
        <View style={styles.bar} />
        <View style={[styles.bar, styles.barShort]} />
      </PressableScale>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="תפריט">
        <View style={styles.list}>
          {links.map((item) => (
            <Pressable
              key={item.key}
              accessibilityRole="link"
              onPress={() => go(() => router.push(item.href))}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
              <Text style={styles.label}>{item.label}</Text>
              <Text style={styles.chevron}>‹</Text>
            </Pressable>
          ))}
          {skeletons > 0 ? <SkeletonRows count={skeletons} /> : null}
          {session ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => go(signOut)}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
              <Text style={[styles.label, styles.signOut]}>התנתקות</Text>
            </Pressable>
          ) : null}
        </View>
        <LegalLinks onNavigate={() => setOpen(false)} />
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.onBrandFill,
    borderWidth: 1,
    borderColor: colors.onBrandBorder,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  bar: { width: 18, height: 2, borderRadius: 1, backgroundColor: colors.onPrimary },
  barShort: { width: 12, alignSelf: 'center' },
  list: { gap: space.xs },
  row: {
    minHeight: 52,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowPressed: { backgroundColor: colors.surface },
  label: { ...type.body, fontWeight: fonts.medium, color: colors.text },
  signOut: { color: colors.danger },
  chevron: { ...type.heading, color: colors.muted },
  skeletonLabel: { width: 120, height: 18, borderRadius: radius.sm },
});
