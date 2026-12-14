import { Icon } from '@/components/Icon';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, type TextStyle, View } from 'react-native';

import { BecomeTutorCard } from '@/components/BecomeTutorCard';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { LegalLinks } from '@/components/LegalPage';
import { LoginForm } from '@/components/LoginForm';
import { ScreenShell } from '@/components/ScreenShell';
import { Section } from '@/components/Section';
import { Skeleton, useShimmer } from '@/components/Skeleton';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import { deleteTutorAlert, fetchLocalities, listTutorAlerts, type TutorAlert } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatIsraeliPhone, normalizeIsraeliPhone, type Locality } from '@/lib/domain';
import { addPhone, verifyAddPhone } from '@/lib/otp';
import { navItems, type NavLink } from '@/lib/nav';
import { alertSummary } from '@/lib/tutorAlerts';
import { whatsappAuthEnabled } from '@/lib/whatsappAuth';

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

const VERIFY_RESEND_SECONDS = 60;

function WhatsAppPhoneSection() {
  const [phone, setPhone] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function sendToE164(e164: string) {
    setError(null);
    setBusy(true);
    try {
      await addPhone(e164);
      setPending(e164);
      setCode('');
      setWait(VERIFY_RESEND_SECONDS);
    } catch {
      setError('לא הצלחנו לשלוח את הקוד. נסו שוב בעוד דקה.');
    } finally {
      setBusy(false);
    }
  }

  async function requestCode() {
    const normalized = normalizeIsraeliPhone(phone.trim());
    if ('error' in normalized) {
      setError(normalized.error);
      return;
    }
    await sendToE164(normalized.phone);
  }

  async function confirmCode() {
    if (!pending) return;
    if (!/^\d{6}$/.test(code)) {
      setError('יש להזין את 6 הספרות מוואטסאפ');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await verifyAddPhone(pending, code);
      setPending(null);
      setPhone('');
      setCode('');
    } catch {
      setError('הקוד שגוי או שפג תוקפו. אפשר לבקש קוד חדש.');
    } finally {
      setBusy(false);
    }
  }

  if (pending) {
    return (
      <Section
        title="אימות מספר וואטסאפ"
        hint={`שלחנו קוד בן 6 ספרות לוואטסאפ של ${formatIsraeliPhone(pending)}.`}>
        <Field
          label="קוד"
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          placeholder="123456"
          error={error ?? undefined}
          style={profileFieldLtr}
        />
        <Button title="אימות" onPress={() => void confirmCode()} busy={busy} block />
        <Button
          title={wait > 0 ? `שליחה חוזרת בעוד ${wait} שניות` : 'שליחת קוד חדש'}
          variant="secondary"
          onPress={() => pending && void sendToE164(pending)}
          disabled={wait > 0 || busy}
          block
        />
        <Button
          title="שינוי מספר"
          variant="secondary"
          onPress={() => {
            setPending(null);
            setError(null);
            setCode('');
          }}
          block
        />
      </Section>
    );
  }

  return (
    <Section title="אימות מספר וואטסאפ" hint="אימות המספר יאפשר התחברות בוואטסאפ בעתיד.">
      <Field
        label="נייד"
        value={phone}
        onChangeText={setPhone}
        inputMode="tel"
        keyboardType="phone-pad"
        autoComplete="tel"
        placeholder="050-1234567"
        error={error ?? undefined}
        style={profileFieldLtr}
      />
      <Button title="שליחת קוד" onPress={() => void requestCode()} busy={busy} block />
    </Section>
  );
}

function Row({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      accessibilityRole={danger ? 'button' : 'link'}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <Text style={[styles.label, danger && styles.danger]}>{label}</Text>
      {danger ? null : <Icon name="chevron-back" size={18} color={colors.muted} />}
    </Pressable>
  );
}

// The profile tab: the sign-in form, or the account with the menu's rows and sign-out.
function TutorAlertsSection() {
  const [alerts, setAlerts] = useState<TutorAlert[] | null>(null);
  const [localities, setLocalities] = useState<Locality[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const byId = useCallback(
    (id: number | null) => (id != null ? localities?.find((l) => l.id === id)?.name_he : undefined),
    [localities],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [rows, locs] = await Promise.all([listTutorAlerts(), fetchLocalities()]);
        if (active) {
          setAlerts(rows.filter((a) => a.active));
          setLocalities(locs);
        }
      } catch {
        if (active) setLoadFailed(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = () => {
    setLoadFailed(false);
    setAttempt((n) => n + 1);
  };

  const remove = async (id: string) => {
    setBusyId(id);
    setDeleteError(null);
    try {
      await deleteTutorAlert(id);
      setAlerts((prev) => prev?.filter((a) => a.id !== id) ?? []);
    } catch {
      setDeleteError('לא ניתן למחוק את ההתראה. נסו שוב.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Section title="ההתראות שלי">
      {loadFailed ? (
        <ErrorState message="לא ניתן לטעון את ההתראות." onRetry={retry} />
      ) : alerts === null ? (
        <LoadingState label="טוענים התראות">
          <SkeletonRows count={2} />
        </LoadingState>
      ) : alerts.length === 0 ? (
        <EmptyState title="אין התראות שמורות." hint='התראות על מורים חדשים נוצרות מתוך חיפוש מורים, בלחיצה על "יצירת התראה".' />
      ) : (
        <View style={styles.list}>
          {alerts.map((a) => (
            <View key={a.id} style={styles.alertRow}>
              <Text style={styles.label}>{alertSummary(a, byId(a.locality))}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="מחיקת התראה"
                disabled={busyId === a.id}
                onPress={() => void remove(a.id)}
                hitSlop={8}
                style={({ pressed }) => [styles.alertDelete, pressed && styles.rowPressed]}>
                <Text style={styles.danger}>{busyId === a.id ? '…' : 'מחיקה'}</Text>
              </Pressable>
            </View>
          ))}
          {deleteError ? (
            <Text role="alert" style={[styles.danger, styles.alertError]}>
              {deleteError}
            </Text>
          ) : null}
        </View>
      )}
    </Section>
  );
}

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
    const guestSubtitle = whatsappAuthEnabled()
      ? 'התחברות בקוד בוואטסאפ או במייל, בלי סיסמה'
      : 'התחברות בקוד למייל, בלי סיסמה';
    return (
      <ScreenShell title="פרופיל" subtitle={guestSubtitle} back={null}>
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
  const showWhatsAppVerify = whatsappAuthEnabled() && !session.user.phone_confirmed_at;
  return (
    <ScreenShell title="פרופיל" back={null}>
      <Section>
        <View style={styles.account}>
          <View style={styles.accountIcon}>
            <Icon name="person" size={22} color={colors.primary} />
          </View>
          <View style={styles.accountText}>
            <Text style={ui.muted}>התחברת עם</Text>
            <Text style={[styles.email, styles.emailBreak]}>{session.user.email}</Text>
          </View>
        </View>
      </Section>
      {showTutorJoin ? <BecomeTutorCard /> : null}
      {showWhatsAppVerify ? <WhatsAppPhoneSection /> : null}
      <TutorAlertsSection />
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

const profileFieldLtr = { textAlign: 'left' as const };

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
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  alertDelete: { paddingVertical: space.xs, paddingHorizontal: space.xs },
  alertError: { ...type.small, paddingHorizontal: space.md, paddingBottom: space.sm },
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
