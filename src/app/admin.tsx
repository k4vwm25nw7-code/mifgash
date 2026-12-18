import { Link } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BookingCard, BookingCardSkeleton } from '@/components/BookingCard';
import { Button } from '@/components/Button';
import { ConfirmApproveSheet } from '@/components/ConfirmApproveSheet';
import { ConfirmCancelSheet } from '@/components/ConfirmCancelSheet';
import { ConfirmRejectSheet } from '@/components/ConfirmRejectSheet';
import { ConfirmUnlistSheet } from '@/components/ConfirmUnlistSheet';
import { Enter } from '@/components/Enter';
import { ListItem } from '@/components/ListItem';
import { PressableScale } from '@/components/PressableScale';
import { menuBack, ScreenShell } from '@/components/ScreenShell';
import { SectionHeader } from '@/components/Section';
import { SignInPrompt } from '@/components/SignInPrompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { TutorCard, TutorCardSkeleton } from '@/components/TutorCard';
import { colors, fonts, radius, shadow, space, type, ui } from '@/components/theme';
import {
  adminSetTutorStatus,
  listAdminUpcomingBookings,
  listOpenReports,
  listPendingTutors,
  listTutorReadiness,
  listTutorsByStatus,
  markReportHandled,
  type Booking,
  type ContentReport,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  bookingStudentName,
  canApproveTutor,
  tutorReadinessLabels,
  updateThenReload,
  type Tutor,
  type TutorReadinessFlags,
  type TutorStatus,
} from '@/lib/domain';
import { formatDate } from '@/lib/format';
import { reportReasonLabel, reportTargetLabel } from '@/lib/moderation';

async function fetchAdminData() {
  const [pending, approved, rejected, upcoming, reports] = await Promise.all([
    listPendingTutors(),
    listTutorsByStatus(['approved']),
    listTutorsByStatus(['rejected']),
    listAdminUpcomingBookings(),
    listOpenReports(),
  ]);
  const readiness = await listTutorReadiness([...pending, ...approved, ...rejected].map((t) => t.id));
  return { pending, approved, rejected, upcoming, readiness, reports };
}

const SUBTITLE = 'אישור מורים, הסרה מהחיפוש, ביטול שיעורים ודיווחים';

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
  const { session, sessionVersion, isAdmin, role, roleLoading, loading } = useAuth();
  if (loading || (session && roleLoading)) {
    return (
      <ScreenShell title="ניהול" subtitle={SUBTITLE} back={menuBack(role)}>
        <AdminSkeleton />
      </ScreenShell>
    );
  }
  if (!session) {
    return (
      <ScreenShell title="ניהול" subtitle={SUBTITLE} back={menuBack(role)}>
        <SignInPrompt message="עמוד הניהול דורש התחברות." next="/admin" />
      </ScreenShell>
    );
  }
  if (!isAdmin) {
    return (
      <ScreenShell title="ניהול" subtitle={SUBTITLE} back={menuBack(role)}>
        <EmptyState title="אין לך הרשאה לעמוד זה." />
      </ScreenShell>
    );
  }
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
      <SectionHeader>{title}</SectionHeader>
      {count !== undefined ? (
        <View style={styles.count}>
          <Text style={styles.countText}>{count}</Text>
        </View>
      ) : null}
    </View>
  );
}

const APPROVAL_ERRORS: Record<string, string> = {
  'tutor has no lesson types':
    'אי אפשר לאשר מורה בלי סוג שיעור. צריך להוסיף סוג שיעור ומחיר בעמוד הזמינות של המורה.',
};

type SheetMount<T> = { item: T; open: boolean; session: number };

function AdminPanel() {
  const { role } = useAuth();
  const [pending, setPending] = useState<Tutor[] | null>(null);
  const [approved, setApproved] = useState<Tutor[]>([]);
  const [rejected, setRejected] = useState<Tutor[]>([]);
  const [upcoming, setUpcoming] = useState<Booking[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [readiness, setReadiness] = useState<Record<string, TutorReadinessFlags>>({});
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<SheetMount<Tutor> | null>(null);
  const [unlisting, setUnlisting] = useState<SheetMount<Tutor> | null>(null);
  const [approving, setApproving] = useState<SheetMount<Tutor> | null>(null);
  const [cancelling, setCancelling] = useState<SheetMount<Booking> | null>(null);
  const sheetSession = useRef(0);
  const mounted = useRef(true);

  const apply = (data: Awaited<ReturnType<typeof fetchAdminData>>) => {
    if (!mounted.current) return;
    setPending(data.pending);
    setApproved(data.approved);
    setRejected(data.rejected);
    setUpcoming(data.upcoming);
    setReports(data.reports);
    setReadiness(data.readiness);
  };

  useEffect(() => {
    mounted.current = true;
    fetchAdminData().then(apply, () => mounted.current && setError('הטעינה נכשלה'));
    return () => {
      mounted.current = false;
    };
  }, []);

  function retry() {
    setError(null);
    fetchAdminData().then(apply, () => mounted.current && setError('הטעינה נכשלה'));
  }

  async function decide(id: string, status: TutorStatus, rejectionReason?: string | null) {
    setBusyId(id);
    setError(null);
    const out = await updateThenReload(() => adminSetTutorStatus(id, status, rejectionReason), fetchAdminData);
    if (!mounted.current) return;
    setBusyId(null);
    if (out.kind === 'ok') {
      apply(out.data);
    } else if (out.kind === 'reload_failed') {
      // The lists are stale: show the load error with its retry button.
      setPending(null);
      setError('הסטטוס עודכן, אבל רענון הרשימות נכשל.');
    } else {
      const msg = out.error instanceof Error ? out.error.message : '';
      setError(APPROVAL_ERRORS[msg] || (msg === 'rejection reason too long' ? 'סיבת הדחייה ארוכה מדי.' : 'העדכון נכשל.'));
    }
  }

  async function handleReport(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await markReportHandled(id);
      if (!mounted.current) return;
      setReports((rows) => rows.filter((report) => report.id !== id));
    } catch {
      if (mounted.current) setError('עדכון הדיווח נכשל.');
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }

  function onBookingCancelled(id: string) {
    setUpcoming((rows) => rows.filter((b) => b.id !== id));
    setCancelling((c) => (c ? { ...c, open: false } : null));
  }

  const sheetBusy =
    busyId !== null ||
    rejecting?.open === true ||
    unlisting?.open === true ||
    approving?.open === true ||
    cancelling?.open === true;

  function renderPendingCard(t: Tutor, i: number) {
    const flags = readiness[t.id] ?? { lessonTypes: false, hours: false };
    const labels = tutorReadinessLabels(flags);
    const locked = sheetBusy || (rejecting?.open === true && rejecting.item.id === t.id);
    return (
      <ListItem key={t.id}>
        <Enter index={i}>
        <View style={styles.pending}>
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
                disabled={!canApproveTutor(flags) || (locked && busyId !== t.id)}
                block
              />
            </View>
            <View style={styles.flex}>
              <Button
                title="דחייה"
                variant="destructive"
                onPress={() => setRejecting({ item: t, open: true, session: ++sheetSession.current })}
                disabled={locked}
                block
              />
            </View>
          </View>
        </View>
        </Enter>
      </ListItem>
    );
  }

  function renderListedTutor(t: Tutor, i: number, action: 'unlist' | 'approve') {
    const locked = sheetBusy;
    const flags = readiness[t.id] ?? { lessonTypes: false, hours: false };
    const labels = tutorReadinessLabels(flags);
    return (
      <Enter key={t.id} index={i}>
        <View style={styles.pending}>
          <TutorCard tutor={t} favorite={false} />
          {action === 'approve' ? (
            <View style={styles.readiness}>
              <ReadinessChip ok={flags.lessonTypes} label={labels.lessonTypes} />
              <ReadinessChip ok={flags.hours} label={labels.hours} />
            </View>
          ) : null}
          {action === 'approve' && labels.approveHint ? <Text style={styles.approveHint}>{labels.approveHint}</Text> : null}
          {t.is_demo ? <Text style={styles.demoLabel}>מורה לדוגמה</Text> : null}
          <Link href={{ pathname: '/tutor', params: { id: t.id } }} asChild>
            <PressableScale accessibilityRole="link">
              <Text style={styles.profileLink}>צפייה בפרופיל</Text>
            </PressableScale>
          </Link>
          {action === 'unlist' && !t.is_demo ? (
            <Button
              title="הסרה מהחיפוש"
              variant="destructive"
              onPress={() => setUnlisting({ item: t, open: true, session: ++sheetSession.current })}
              disabled={locked}
              block
            />
          ) : null}
          {action === 'approve' ? (
            <Button
              title="אישור מחדש"
              onPress={() => setApproving({ item: t, open: true, session: ++sheetSession.current })}
              busy={busyId === t.id}
              disabled={!canApproveTutor(flags) || (locked && busyId !== t.id)}
              block
            />
          ) : null}
        </View>
      </Enter>
    );
  }

  return (
    <ScreenShell title="ניהול" subtitle={SUBTITLE} back={menuBack(role)}>
      {error ? <ErrorState message={error} onRetry={pending ? undefined : retry} /> : null}
      {!pending && !error ? <AdminSkeleton /> : null}
      {pending ? (
        <>
          <SectionTitle title="מורים ממתינים לאישור" count={pending.length} />
          {pending.length === 0 ? (
            <EmptyState title="אין מורים ממתינים." hint="מורים חדשים שנרשמים יופיעו כאן לאישור." />
          ) : null}
          {pending.map((t, i) => renderPendingCard(t, i))}

          <SectionTitle title="מורים מאושרים בחיפוש" count={approved.length} />
          {approved.length === 0 ? <EmptyState title="אין מורים מאושרים." /> : null}
          {approved.map((t, i) => renderListedTutor(t, i, 'unlist'))}

          <SectionTitle title="מורים שלא אושרו" count={rejected.length} />
          {rejected.length === 0 ? <EmptyState title="אין מורים שנדחו." /> : null}
          {rejected.map((t, i) => renderListedTutor(t, i, 'approve'))}

          <SectionTitle title="דיווחים פתוחים" count={reports.length} />
          {reports.length === 0 ? <EmptyState title="אין דיווחים פתוחים." /> : null}
          <View style={styles.list}>
            {reports.map((report) => (
              <View key={report.id} style={styles.pending}>
                <Text style={ui.heading}>
                  {reportTargetLabel(report.target_type)} · {reportReasonLabel(report.reason)}
                </Text>
                <Text style={styles.approveHint}>{formatDate(report.created_at)}</Text>
                {report.details ? <Text style={styles.approveHint}>{report.details}</Text> : null}
                {report.target_type === 'tutor' ? (
                  <Link href={{ pathname: '/tutor', params: { id: report.target_id } }} asChild>
                    <PressableScale accessibilityRole="link">
                      <Text style={styles.profileLink}>צפייה בפרופיל</Text>
                    </PressableScale>
                  </Link>
                ) : (
                  <Text style={styles.demoLabel}>{report.target_id}</Text>
                )}
                <Button
                  title="סימון כטופל"
                  onPress={() => void handleReport(report.id)}
                  busy={busyId === report.id}
                  disabled={sheetBusy && busyId !== report.id}
                  block
                />
              </View>
            ))}
          </View>

          <SectionTitle title="שיעורים קרובים לביטול" count={upcoming.length} />
          {upcoming.length === 0 ? <EmptyState title="אין שיעורים קרובים לביטול." /> : null}
          <View style={styles.list}>
            {upcoming.map((b, i) => (
              <ListItem key={b.id}>
                <Enter index={i}>
                <View style={styles.bookingRow}>
                  <BookingCard booking={b} showTutor />
                  <Button
                    title="ביטול השיעור"
                    variant="destructive"
                    onPress={() => setCancelling({ item: b, open: true, session: ++sheetSession.current })}
                    disabled={sheetBusy}
                    block
                  />
                </View>
                </Enter>
              </ListItem>
            ))}
          </View>
        </>
      ) : null}
      {rejecting ? (
        <ConfirmRejectSheet
          key={rejecting.session}
          open={rejecting.open}
          onClose={() => setRejecting((r) => (r ? { ...r, open: false } : null))}
          tutorName={rejecting.item.display_name}
          onConfirm={(reason) => decide(rejecting.item.id, 'rejected', reason)}
        />
      ) : null}
      {unlisting ? (
        <ConfirmUnlistSheet
          key={unlisting.session}
          open={unlisting.open}
          onClose={() => setUnlisting((r) => (r ? { ...r, open: false } : null))}
          tutorName={unlisting.item.display_name}
          onConfirm={() => decide(unlisting.item.id, 'pending')}
        />
      ) : null}
      {approving ? (
        <ConfirmApproveSheet
          key={approving.session}
          open={approving.open}
          onClose={() => setApproving((r) => (r ? { ...r, open: false } : null))}
          tutorName={approving.item.display_name}
          onConfirm={() => decide(approving.item.id, 'approved')}
        />
      ) : null}
      {cancelling ? (
        <ConfirmCancelSheet
          key={cancelling.session}
          open={cancelling.open}
          onClose={() => setCancelling((c) => (c ? { ...c, open: false } : null))}
          booking={cancelling.item}
          partyName={bookingStudentName(cancelling.item.student_name)}
          onCancelled={() => onBookingCancelled(cancelling.item.id)}
        />
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  bookingRow: { gap: space.sm },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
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
  demoLabel: { ...type.caption, color: colors.muted },
  profileLink: { ...type.caption, fontSize: 13, fontWeight: fonts.medium, color: colors.primary },
  decision: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});