import { Link } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BookingCard, BookingCardSkeleton } from '@/components/BookingCard';
import { Button } from '@/components/Button';
import { ConfirmRejectSheet } from '@/components/ConfirmRejectSheet';
import { Enter } from '@/components/Enter';
import { PressableScale } from '@/components/PressableScale';
import { ScreenShell } from '@/components/ScreenShell';
import { SignInPrompt } from '@/components/SignInPrompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { TutorCard, TutorCardSkeleton } from '@/components/TutorCard';
import { colors, fonts, radius, shadow, space, type } from '@/components/theme';
import {
  adminSetTutorStatus,
  listBookings,
  listPendingTutors,
  listTutorReadiness,
  type Booking,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { tutorReadinessLabels, type Tutor, type TutorReadinessFlags, type TutorStatus } from '@/lib/domain';

async function fetchAdminData() {
  const [tutors, bookings] = await Promise.all([listPendingTutors(), listBookings({})]);
  const readiness = await listTutorReadiness(tutors.map((t) => t.id));
  return { tutors, bookings, readiness };
}

const SUBTITLE = 'אישור מורים חדשים וכל ההזמנות';

function AdminSkeleton() {
  return (
    <LoadingState label="טוענים את עמוד הניהול">
      <View style={styles.list}>
        <TutorCardSkeleton />
        <BookingCardSkeleton />
        <BookingCardSkeleton />
      </View>
    </LoadingState>
  );
}

export default function Admin() {
  const { session, sessionVersion, role, roleLoading, loading } = useAuth();
  if (loading || (session && roleLoading)) {
    return (
      <ScreenShell title="ניהול" subtitle={SUBTITLE}>
        <AdminSkeleton />
      </ScreenShell>
    );
  }
  if (!session) {
    return (
      <ScreenShell title="ניהול" subtitle={SUBTITLE}>
        <SignInPrompt message="עמוד הניהול דורש התחברות." />
      </ScreenShell>
    );
  }
  if (role !== 'admin') {
    return (
      <ScreenShell title="ניהול" subtitle={SUBTITLE}>
        <EmptyState title="אין לך הרשאה לעמוד זה." />
      </ScreenShell>
    );
  }
  // Mounted only while the current user is a confirmed admin and keyed by session,
  // so losing the role, signing out or switching accounts discards all admin data.
  return <AdminPanel key={sessionVersion} />;
}

function ReadinessChip({ ok, label }: { ok: boolean; label: string }) {
  const tint = ok ? colors.successTint : colors.dangerTint;
  const tone = ok ? colors.success : colors.danger;
  return (
    <View style={[styles.chip, { backgroundColor: tint }]}>
      <View style={[styles.chipDot, { backgroundColor: tone }]} />
      <Text style={[styles.chipLabel, { color: tone }]}>{label}</Text>
    </View>
  );
}

function SectionTitle({ title, count }: { title: string; count?: number }) {
  return (
    <View style={styles.sectionTitle}>
      <Text role="heading" aria-level={2} style={styles.sectionHeading}>
        {title}
      </Text>
      {count !== undefined ? (
        <View style={styles.count}>
          <Text style={styles.countText}>{count}</Text>
        </View>
      ) : null}
    </View>
  );
}

// Why an approval was refused, by the message adminSetTutorStatus throws.
const APPROVAL_ERRORS: Record<string, string> = {
  'tutor has no lesson types':
    'אי אפשר לאשר מורה בלי סוג שיעור. צריך להוסיף סוג שיעור ומחיר בעמוד הזמינות של המורה.',
};

function AdminPanel() {
  const [pending, setPending] = useState<Tutor[] | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [readiness, setReadiness] = useState<Record<string, TutorReadinessFlags>>({});
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // The tutor the reject sheet asks about; kept while the sheet animates closed.
  const [rejecting, setRejecting] = useState<{ tutor: Tutor; open: boolean; session: number } | null>(null);
  const sheetSession = useRef(0);
  const mounted = useRef(true);

  const apply = (data: Awaited<ReturnType<typeof fetchAdminData>>) => {
    if (!mounted.current) return;
    setPending(data.tutors);
    setBookings(data.bookings);
    setReadiness(data.readiness);
  };

  useEffect(() => {
    mounted.current = true;
    fetchAdminData().then(apply, () => mounted.current && setError('הטעינה נכשלה'));
    return () => {
      mounted.current = false;
    };
  }, []);

  // Retry is offered only while the lists have not loaded.
  function retry() {
    setError(null);
    fetchAdminData().then(apply, () => mounted.current && setError('הטעינה נכשלה'));
  }

  async function decide(id: string, status: TutorStatus, rejectionReason?: string | null) {
    setBusyId(id);
    setError(null);
    try {
      await adminSetTutorStatus(id, status, rejectionReason);
      apply(await fetchAdminData());
    } catch (e) {
      if (mounted.current) {
        const msg = e instanceof Error ? e.message : '';
        setError(APPROVAL_ERRORS[msg] || (msg === 'rejection reason too long' ? 'סיבת הדחייה ארוכה מדי.' : 'העדכון נכשל.'));
      }
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }

  return (
    <ScreenShell title="ניהול" subtitle={SUBTITLE}>
      {error ? <ErrorState message={error} onRetry={pending ? undefined : retry} /> : null}
      {!pending && !error ? <AdminSkeleton /> : null}
      {pending ? (
        <>
          <SectionTitle title="מורים ממתינים לאישור" count={pending.length} />
          {pending.length === 0 ? (
            <EmptyState title="אין מורים ממתינים." hint="מורים חדשים שנרשמים יופיעו כאן לאישור." />
          ) : null}
          {pending.map((t, i) => {
            const flags = readiness[t.id] ?? { lessonTypes: false, hours: false };
            const labels = tutorReadinessLabels(flags);
            // One decision at a time, and none for a tutor whose reject sheet is open.
            const locked = busyId !== null || (rejecting?.open === true && rejecting.tutor.id === t.id);
            return (
            <Enter key={t.id} index={i}>
              <View style={styles.pending}>
                {/* Pending tutors cannot be saved. */}
                <TutorCard tutor={t} favorite={false} />
                <View style={styles.readiness}>
                  <ReadinessChip ok={flags.lessonTypes} label={labels.lessonTypes} />
                  <ReadinessChip ok={flags.hours} label={labels.hours} />
                </View>
                {labels.approveHint ? <Text style={styles.approveHint}>{labels.approveHint}</Text> : null}
                <Link href={{ pathname: '/tutor', params: { id: t.id } }} asChild>
                  <PressableScale accessibilityRole="link">
                    <Text style={styles.profileLink}>צפייה בפרופיל</Text>
                  </PressableScale>
                </Link>
                <View style={styles.decision}>
                  <View style={styles.flex}>
                    <Button
                      title="אישור"
                      onPress={() => decide(t.id, 'approved')}
                      busy={busyId === t.id}
                      disabled={locked && busyId !== t.id}
                      block
                    />
                  </View>
                  <View style={styles.flex}>
                    <Button
                      title="דחייה"
                      variant="destructive"
                      onPress={() => setRejecting({ tutor: t, open: true, session: ++sheetSession.current })}
                      disabled={locked}
                      block
                    />
                  </View>
                </View>
              </View>
            </Enter>
            );
          })}
          <SectionTitle title="כל ההזמנות" count={bookings.length} />
          {bookings.length === 0 ? <EmptyState title="אין עדיין הזמנות." /> : null}
          <View style={styles.list}>
            {bookings.map((b, i) => (
              <Enter key={b.id} index={i}>
                <BookingCard booking={b} />
              </Enter>
            ))}
          </View>
        </>
      ) : null}
      {rejecting ? (
        <ConfirmRejectSheet
          key={rejecting.session}
          open={rejecting.open}
          onClose={() => setRejecting((r) => (r ? { ...r, open: false } : null))}
          tutorName={rejecting.tutor.display_name}
          onConfirm={(reason) => decide(rejecting.tutor.id, 'rejected', reason)}
        />
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  sectionHeading: { ...type.heading, color: colors.text },
  count: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { ...type.caption, fontSize: 13, fontWeight: fonts.bold, color: colors.primary },
  pending: {
    gap: space.md,
    padding: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    boxShadow: shadow.card,
  },
  readiness: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 24,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
  },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipLabel: { ...type.caption, fontSize: 13, lineHeight: 18, fontWeight: fonts.medium },
  approveHint: { ...type.small, color: colors.muted },
  profileLink: { ...type.caption, fontSize: 13, fontWeight: fonts.medium, color: colors.primary },
  decision: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});
