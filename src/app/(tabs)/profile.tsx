import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, type TextStyle, View } from 'react-native';

import { BecomeTutorCard } from '@/components/BecomeTutorCard';
import { LegalLinks } from '@/components/LegalPage';
import { LoginForm } from '@/components/LoginForm';
import { ScreenShell } from '@/components/ScreenShell';
import { Section } from '@/components/Section';
import { Skeleton, useShimmer } from '@/components/Skeleton';
import { LoadingState } from '@/components/States';
import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import { useAuth } from '@/lib/auth';
import { navItems, type NavLink } from '@/lib/nav';

const FAMILY_LINK: NavLink = { key: 'family', href: '/family', label: 'המשפחה' };

function withFamily(links: NavLink[], role: 'student' | 'tutor' | 'admin' | null) {
  const out = links.flatMap((item) => (item.href === '/my-bookings' ? [item, FAMILY_LINK] : [item]));
  if (role !== 'tutor' && !out.some((item) => item.href === '/family')) out.unshift(FAMILY_LINK);
  return out;
}

// Placeholder rows shaped like the account card's rows.
function SkeletonRows({ count }: { count: number }) {
  const shimmer = useShimmer();
  return Array.from({ length: count }, (_, i) => (
    <View key={i} style={styles.row}>
      <Skeleton shimmer={shimmer} style={styles.skeletonLabel} />
    </View>
  ));
}

function Row({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      accessibilityRole={danger ? 'button' : 'link'}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <Text style={[styles.label, danger && styles.danger]}>{label}</Text>
      {danger ? null : <Ionicons name="chevron-back" size={18} color={colors.muted} />}
    </Pressable>
  );
}

// The profile tab: the sign-in form, or the account with the menu's rows and sign-out.
export default function Profile() {
  const { session, loading, role, roleLoading, signOut } = useAuth();

  if (loading) {
    return (
      <ScreenShell title="פרופיל" back={null}>
        <LoadingState label="טוענים את הפרופיל">
          <View style={styles.list}>
            <SkeletonRows count={3} />
          </View>
        </LoadingState>
      </ScreenShell>
    );
  }

  if (!session) {
    return (
      <ScreenShell title="פרופיל" subtitle="התחברות בקוד למייל, בלי סיסמה" back={null}>
        <LoginForm />
        <BecomeTutorCard />
        <LegalLinks />
      </ScreenShell>
    );
  }

  const items = navItems({ signedIn: true, role, roleLoading });
  const navLinks = items.filter((item): item is NavLink => !('skeleton' in item));
  const links = roleLoading ? navLinks : withFamily(navLinks, role);
  const skeletons = items.length - links.length;
  const showTutorJoin = !roleLoading && role !== 'tutor';
  return (
    <ScreenShell title="פרופיל" back={null}>
      <Section>
        <View style={styles.account}>
          <View style={styles.accountIcon}>
            <Ionicons name="person" size={22} color={colors.primary} />
          </View>
          <View style={styles.accountText}>
            <Text style={ui.muted}>מחובר/ת כ-</Text>
            <Text style={[styles.email, styles.emailBreak]}>{session.user.email}</Text>
          </View>
        </View>
      </Section>
      {showTutorJoin ? <BecomeTutorCard /> : null}
      <View style={styles.list}>
        {links.map((item) => (
          <Row key={item.key} label={item.label} onPress={() => router.push(item.href)} />
        ))}
        {skeletons > 0 ? (
          <View role="progressbar" aria-label="טוענים את התפריט">
            <SkeletonRows count={skeletons} />
          </View>
        ) : null}
        <Row label="התנתקות" onPress={signOut} danger />
        <Row label="מחיקת חשבון" onPress={() => router.push('/delete-account')} danger />
      </View>
      <LegalLinks />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  account: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  accountIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountText: { flex: 1, alignItems: 'flex-start' },
  // Addresses are Latin: keep them left-to-right inside the RTL card.
  email: { ...type.body, fontWeight: fonts.medium, color: colors.text, writingDirection: 'ltr' },
  emailBreak: (Platform.OS === 'web' ? { wordBreak: 'break-all' } : {}) as TextStyle,
  list: {
    ...ui.card,
    padding: space.xs,
    gap: 0,
  },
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
  danger: { color: colors.danger },
  skeletonLabel: { width: 120, height: 18, borderRadius: radius.sm },
});
