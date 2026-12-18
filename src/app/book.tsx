import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { AddToCalendar } from '@/components/LessonExtras';
import { Enter } from '@/components/Enter';
import { Field } from '@/components/Field';
import { haptic } from '@/components/PressableScale';
import { backTo, ScreenShell } from '@/components/ScreenShell';
import { Banner, Section } from '@/components/Section';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Skeleton, useShimmer } from '@/components/Skeleton';
import { FindProButton } from '@/components/FindProButton';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { StudentSwitcher } from '@/components/StudentSwitcher';
import { LessonReminderOffer } from '@/components/LessonReminderOffer';
import { SuccessBurst } from '@/components/SuccessBurst';
import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import { blockRelation, bookSlot, getLessonType, getTutor, type BookingResult } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useFamily } from '@/lib/family';
import {
  bookingAwaitingApproval,
  bookingConfirmedLine,
  bookingNoteLabel,
  bookingRequestSent,
  bookingSentForApproval,
  bookingWillConfirm,
  changeTimeQuestion,
  DEMO_TUTOR_LABEL,
  DEMO_TUTOR_NOTE,
  formatPrice,
  mapBookingError,
  NOTE_MAX,
  validateBooking,
  type LessonType,
  type Tutor,
} from '@/lib/domain';
import { formatDate, formatTimeRange } from '@/lib/format';
import { bookLoginNext } from '@/lib/nav';
import {
  blockedBookingMessage,
  BLOCK_CHECK_FAILED_MESSAGE,
  CONTACT_FORBIDDEN_MESSAGE,
  forbidsContact,
  settleBlockCheck,
  type BlockCheck,
} from '@/lib/moderation';

// Same footprint as the summary card.
function SummarySkeleton() {
  const shimmer = useShimmer();
  return (
    <LoadingState label="טוענים את פרטי השיעור">
      <View style={styles.skeletonCard}>
        <View style={styles.who}>
          <Skeleton shimmer={shimmer} style={styles.skeletonAvatar} />
          <View style={styles.whoText}>
            <Skeleton shimmer={shimmer} style={styles.skeletonName} />
            <Skeleton shimmer={shimmer} style={styles.skeletonLine} />
          </View>
        </View>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} shimmer={shimmer} style={styles.skeletonFact} />
        ))}
      </View>
    </LoadingState>
  );
}

function Shell({ footer, children }: { footer?: ReactNode; children: ReactNode }) {
  return (
    <ScreenShell
      title="אישור הזמנה"
      subtitle="בדיקה אחרונה לפני ששולחים"
      back={backTo('/')}
      footer={footer}>
      {children}
    </ScreenShell>
  );
}

export default function BookScreen() {
  const { type, start } = useLocalSearchParams<{ type?: string; start?: string }>();
  const { session, role, roleLoading, loading } = useAuth();
  if (loading) {
    return (
      <Shell>
        <SummarySkeleton />
      </Shell>
    );
  }
  if (!session) {
    return (
      <Shell>
        <SignInPrompt message="כדי להזמין שיעור יש להתחבר." next={bookLoginNext(type, start)} />
      </Shell>
    );
  }
  if (roleLoading) {
    return (
      <Shell>
        <SummarySkeleton />
      </Shell>
    );
  }
  if (role !== 'student') {
    return (
      <Shell>
        <EmptyState title="רק תלמידים יכולים להזמין שיעורים." action={<FindProButton />} />
      </Shell>
    );
  }
  if (!type || !start || Number.isNaN(Date.parse(start))) {
    return (
      <Shell>
        <EmptyState title="המועד לא נמצא." action={<FindProButton />} />
      </Shell>
    );
  }
  // Keyed by user and slot so a draft never carries over to another account or slot.
  return (
    <Book
      key={`${session.user.id}:${type}:${start}`}
      typeId={type}
      start={new Date(start).toISOString()}
    />
  );
}

type Loaded = { lessonType: LessonType; tutor: Tutor; relation: BlockCheck };

function Book({ typeId, start }: { typeId: string; start: string }) {
  const [data, setData] = useState<Loaded | null | undefined>(undefined);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BookingResult | null>(null);
  const family = useFamily();

  useEffect(() => {
    let active = true;
    (async () => {
      const lessonType = await getLessonType(typeId);
      const tutor = lessonType ? await getTutor(lessonType.tutor_id) : null;
      if (!lessonType || !tutor) return null;
      const relation = await settleBlockCheck(blockRelation(tutor.id));
      return { lessonType, tutor, relation };
    })().then(
      (loaded) => {
        if (!active) return;
        setLoadFailed(false);
        setData(loaded);
      },
      () => active && setLoadFailed(true),
    );
    return () => {
      active = false;
    };
  }, [typeId, attempt]);

  if (result) {
    const confirmed = result.booking_status === 'confirmed';
    return (
      <Shell>
        <Section>
          <SuccessBurst celebrate={confirmed} />
          <Text role="status" style={styles.successText}>
            {confirmed ? bookingConfirmedLine(data?.tutor.subjects) : bookingRequestSent(data?.tutor.subjects)}
          </Text>
          <LessonReminderOffer moment="booking" />
          {data ? (
            <AddToCalendar
              viewer="student"
              booking={{
                id: result.booking_id,
                starts_at: start,
                ends_at: new Date(Date.parse(start) + data.lessonType.minutes * 60_000).toISOString(),
                note,
                lesson_types: { name: data.lessonType.name },
                tutor_id: data.tutor.id,
                tutors: data.tutor,
              }}
            />
          ) : null}
          <Button title="לשיעורים שלי" onPress={() => router.push('/my-bookings')} block />
        </Section>
      </Shell>
    );
  }

  const retryLoad = () => {
    setLoadFailed(false);
    setData(undefined);
    setAttempt((n) => n + 1);
  };
  if (loadFailed) {
    return (
      <Shell>
        <ErrorState message="לא הצלחנו לטעון את פרטי השיעור" onRetry={retryLoad} />
      </Shell>
    );
  }
  if (data === undefined) {
    return (
      <Shell>
        <SummarySkeleton />
      </Shell>
    );
  }
  if (data === null) {
    return (
      <Shell>
        <EmptyState title="סוג השיעור לא נמצא." action={<FindProButton />} />
      </Shell>
    );
  }
  const { lessonType, tutor } = data;
  if (data.relation === 'unknown') {
    return (
      <Shell>
        <ErrorState message={BLOCK_CHECK_FAILED_MESSAGE} onRetry={retryLoad} />
      </Shell>
    );
  }
  if (tutor.status !== 'approved') {
    return (
      <Shell>
        <EmptyState title={bookingAwaitingApproval(tutor.subjects)} action={<FindProButton />} />
      </Shell>
    );
  }
  if (tutor.is_demo) {
    return (
      <Shell>
        <EmptyState title={DEMO_TUTOR_LABEL} hint={DEMO_TUTOR_NOTE} action={<FindProButton />} />
      </Shell>
    );
  }
  if (forbidsContact(data.relation)) {
    return (
      <Shell>
        <EmptyState title={CONTACT_FORBIDDEN_MESSAGE} action={<FindProButton />} />
      </Shell>
    );
  }
  const end = new Date(Date.parse(start) + lessonType.minutes * 60_000);

  async function submit() {
    const invalid = validateBooking({ note });
    setError(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      let relation: BlockCheck;
      try {
        relation = await blockRelation(tutor.id);
      } catch {
        haptic('error');
        setError('לא הצלחנו לבדוק אם אפשר לקבוע. נסו שוב.');
        return;
      }
      if (forbidsContact(relation)) {
        haptic('error');
        setError(CONTACT_FORBIDDEN_MESSAGE);
        return;
      }
      setResult(await bookSlot(lessonType.id, start, note, family.selectedId ?? undefined));
    } catch (e) {
      haptic('error');
      const message = e instanceof Error ? e.message : '';
      setError(blockedBookingMessage(message) ?? mapBookingError(message, false));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell
      footer={
        <View style={styles.footer}>
          <View>
            <Text style={styles.footerCaption}>{lessonType.minutes} דקות</Text>
            <Text style={styles.footerPrice}>{formatPrice(lessonType.price_ils)}</Text>
          </View>
          <View style={styles.flex}>
            <Button title="הזמנת השיעור" onPress={submit} busy={busy} block />
          </View>
        </View>
      }>
      <Enter>
        <Section>
          <View style={styles.who}>
            <Avatar name={tutor.display_name} uri={tutor.photo_url} seed={tutor.id} size={56} />
            <View style={styles.whoText}>
              <Text style={ui.heading} numberOfLines={1}>
                {tutor.display_name}
              </Text>
              <Text style={ui.muted} numberOfLines={1}>
                {lessonType.name} · {lessonType.minutes} דקות
              </Text>
            </View>
          </View>
          <View style={styles.facts}>
            <Fact label="תאריך" value={formatDate(start)} />
            <Fact label="שעה" value={formatTimeRange(start, end)} caption="שעון ישראל" />
            <Fact label="מחיר" value={formatPrice(lessonType.price_ils)} strong />
          </View>
        </Section>
      </Enter>
      <Enter index={1}>
        <Section title="מה קורה אחרי">
          <Text style={ui.muted}>
            {tutor.auto_confirm ? `${bookingWillConfirm(tutor.subjects)} ` : `${bookingSentForApproval(tutor.subjects)} `}
            {changeTimeQuestion(tutor.cancel_window_hours)}
          </Text>
        </Section>
      </Enter>
      <Enter index={2}>
        <Section>
          <StudentSwitcher
            label="השיעור בשביל"
            profiles={family.profiles}
            selectedId={family.selectedId}
            onSelect={family.select}
          />
          <Field
            label={bookingNoteLabel(tutor.subjects)}
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={NOTE_MAX}
            placeholder="נושא השיעור, כיתה, מה חשוב לך"
            hint={`${note.trim().length}/${NOTE_MAX}`}
          />
        </Section>
      </Enter>
      {error ? <Banner tone="danger" message={error} /> : null}
    </Shell>
  );
}

function Fact({ label, value, caption, strong }: { label: string; value: string; caption?: string; strong?: boolean }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <View style={styles.factValueCol}>
        <Text style={strong ? styles.factPrice : styles.factValue}>{value}</Text>
        {caption ? <Text style={styles.factCaption}>{caption}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  whoText: { flex: 1, gap: 2, alignItems: 'flex-start' },
  facts: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  fact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  factLabel: { ...type.small, color: colors.muted },
  factValueCol: { alignItems: 'flex-end', flexShrink: 1 },
  factValue: { ...type.body, fontWeight: fonts.medium, color: colors.text, textAlign: 'left' },
  factCaption: { ...type.caption, color: colors.muted },
  factPrice: { ...type.price, color: colors.primary },
  successText: { ...type.body, fontWeight: fonts.medium, color: colors.text, textAlign: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  footerCaption: { ...type.caption, color: colors.muted },
  footerPrice: { ...type.price, color: colors.text },
  skeletonCard: {
    gap: space.lg,
    padding: space.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  skeletonAvatar: { width: 56, height: 56, borderRadius: 28 },
  skeletonName: { width: 140, height: 18 },
  skeletonLine: { width: 180, height: 12, marginTop: space.xs },
  skeletonFact: { height: 20 },
});
