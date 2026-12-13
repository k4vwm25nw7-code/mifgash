import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { BookingCard, BookingCardSkeleton } from '@/components/BookingCard';
import { AddToCalendar, LessonReminder } from '@/components/LessonExtras';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Enter } from '@/components/Enter';
import { ContactBlock } from '@/components/ContactBlock';
import { Field } from '@/components/Field';
import { PressableScale } from '@/components/PressableScale';
import { ScreenShell } from '@/components/ScreenShell';
import { Segmented } from '@/components/Segmented';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Skeleton, useShimmer } from '@/components/Skeleton';
import { SlotPicker } from '@/components/SlotPicker';
import { EmptyState, ErrorState } from '@/components/States';
import { StudentSwitcher } from '@/components/StudentSwitcher';
import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import {
  getCalendar,
  getTutor,
  listBookings,
  listMyReviews,
  listTutorPrivate,
  setBookingStatus,
  upsertReview,
  type Booking,
  type Calendar,
  type TutorPrivate,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  ACTIVE_STATUSES,
  canStudentCancel,
  jerusalemDay,
  normalizePaymentUrl,
  REVIEW_MAX,
  reviewTargets,
  upcomingReminder,
  type MyReview,
  type Tutor,
} from '@/lib/domain';
import { useFamily } from '@/lib/family';
import { formatDayLabel, formatTimeRange } from '@/lib/format';
import { useNow } from '@/lib/useNow';

export default function MyBookings() {
  const { session, loading } = useAuth();
  if (loading) return <Screen />;
  if (!session) {
    return (
      <Screen>
        <SignInPrompt message="כדי לראות את השיעורים שלך יש להתחבר." />
      </Screen>
    );
  }
  // Keyed by user so switching accounts drops the previous user's private data.
  return <StudentBookings key={session.user.id} />;
}

type Data = {
  // The student profile these bookings are for.
  profileId: string | null;
  bookings: Booking[];
  payments: Record<string, TutorPrivate>;
  // This profile's reviews.
  reviews: MyReview[];
};

async function fetchData(profileId: string | null): Promise<Data> {
  const [bookings, reviews] = await Promise.all([
    profileId ? listBookings({ studentProfileId: profileId }) : [],
    listMyReviews(),
  ]);
  const confirmedTutors: string[] = [];
  for (const b of bookings) {
    if (b.status === 'confirmed' && b.tutor_id) confirmedTutors.push(b.tutor_id);
  }
  const privs = await listTutorPrivate(confirmedTutors);
  return {
    profileId,
    bookings,
    payments: Object.fromEntries(privs.map((p) => [p.tutor_id, p])),
    reviews: reviews.filter((r) => r.student_profile_id === profileId),
  };
}

// Payment (confirmed bookings only) and the tutor's public contact, which is
// null once the tutor is no longer listed.
function Contact({ booking, payment }: { booking: Booking; payment?: TutorPrivate }) {
  // Stored links can bypass the form, so only render allow-listed hosts.
  const normalized = payment ? normalizePaymentUrl(payment.payment_url) : null;
  const paymentUrl = normalized && 'url' in normalized ? normalized.url : null;
  const tutor = booking.tutors;
  if (!paymentUrl && !(tutor && (tutor.phone || tutor.email || tutor.whatsapp))) return null;
  return (
    <View style={styles.panel}>
      {paymentUrl ? (
        <View style={styles.start}>
          <Text style={styles.panelTitle}>תשלום</Text>
          <Button title="לתשלום ב-PayBox / Bit" onPress={() => void Linking.openURL(paymentUrl).catch(() => undefined)} />
        </View>
      ) : null}
      {tutor ? <ContactBlock contact={tutor} /> : null}
    </View>
  );
}

// The student profile's review of the tutor: a new one, or the existing one
// pre-filled for editing.
function ReviewForm({
  studentProfileId,
  tutorId,
  existing,
  onSaved,
}: {
  studentProfileId: string;
  tutorId: string;
  existing: MyReview | null;
  onSaved: (review: MyReview) => void;
}) {
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [body, setBody] = useState(existing?.body ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (rating < 1) {
      setError('יש לבחור דירוג');
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const id = await upsertReview({ studentProfileId, tutorId, rating, body });
      setSaved(true);
      onSaved({ id, student_profile_id: studentProfileId, tutor_id: tutorId, rating, body: body.trim() });
    } catch {
      setError('שמירת הביקורת נכשלה.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>{existing ? 'עדכון הביקורת' : 'איך היה השיעור?'}</Text>
      <View style={ui.row}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Chip key={n} label={`${n} ★`} selected={rating === n} onPress={() => setRating(n)} />
        ))}
      </View>
      <Field
        label="כמה מילים (לא חובה)"
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={REVIEW_MAX}
        hint={`${body.trim().length}/${REVIEW_MAX}`}
      />
      {error ? <Text style={ui.error}>{error}</Text> : null}
      {saved ? <Text style={ui.muted}>הביקורת נשמרה.</Text> : null}
      <Button title={existing ? 'שמירת השינויים' : 'שליחת ביקורת'} onPress={submit} busy={busy} />
    </View>
  );
}

type Moving = { booking: Booking; tutor: Tutor; calendar: Calendar };
type Tab = 'upcoming' | 'past';

function Screen({ summary, children }: { summary?: ReactNode; children?: ReactNode }) {
  return (
    <ScreenShell title="השיעורים שלי" summary={summary} back={null}>
      {children}
    </ScreenShell>
  );
}

function NextLessonSkeleton() {
  const shimmer = useShimmer();
  return (
    <View style={styles.next} aria-hidden>
      <View style={styles.nextText}>
        <Skeleton shimmer={shimmer} onBrand style={styles.skeletonNextLabel} />
        <Skeleton shimmer={shimmer} onBrand style={styles.skeletonNextWhen} />
      </View>
    </View>
  );
}

// "השיעור הבא" with its day, time and tutor; tapping opens its card.
function NextLesson({ next, onPress }: { next: Booking | undefined; onPress: () => void }) {
  if (!next) {
    return (
      <View style={styles.next}>
        <Text style={styles.nextWhen}>אין שיעורים קרובים</Text>
      </View>
    );
  }
  const when = formatDayLabel(jerusalemDay(new Date(next.starts_at)));
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} style={styles.next}>
      <View style={styles.nextText}>
        <Text style={styles.nextLabel}>השיעור הבא</Text>
        <Text style={styles.nextWhen} numberOfLines={1}>
          {when} · {formatTimeRange(next.starts_at, next.ends_at)}
        </Text>
        {next.tutors ? (
          <Text style={styles.nextLabel} numberOfLines={1}>
            עם {next.tutors.display_name}
          </Text>
        ) : null}
      </View>
      <Text style={styles.nextChevron}>‹</Text>
    </PressableScale>
  );
}

const browseAction = { title: 'מציאת מורה', onPress: () => router.push('/') };

function StudentBookings() {
  const family = useFamily();
  const profileId = family.selectedId;
  const familyReady = !family.loading && !family.failed;
  const [loaded, setData] = useState<Data | null>(null);
  // Bookings of another profile are not shown while the selected one loads.
  const data = familyReady && loaded?.profileId === profileId ? loaded : null;
  // Fetch failures (retryable via reload) apart from failed actions.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only the newest fetch (focus or reload) may update data or the load error.
  const latest = useRef(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [moving, setMoving] = useState<Moving | null>(null);
  const [tab, setTab] = useState<Tab>('upcoming');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const now = useNow();

  // Refetch on every focus, e.g. after booking or rescheduling on /book; an
  // open slot picker closes because its booking may have moved.
  useFocusEffect(
    useCallback(() => {
      if (!familyReady) return;
      const request = ++latest.current;
      setMoving(null);
      fetchData(profileId).then(
        (loaded) => {
          if (request !== latest.current) return;
          setData(loaded);
          setLoadError(null);
        },
        () => request === latest.current && setLoadError('לא הצלחנו לטעון את השיעורים'),
      );
      return () => {
        latest.current++;
      };
    }, [familyReady, profileId]),
  );

  async function reload() {
    const request = ++latest.current;
    try {
      const next = await fetchData(profileId);
      if (request !== latest.current) return;
      setData(next);
      setLoadError(null);
    } catch {
      if (request === latest.current) setLoadError('לא הצלחנו לרענן את השיעורים');
    }
  }

  // The review is saved: its form turns into the edit form at once.
  function markReviewed(review: MyReview) {
    setData(
      (d) =>
        d && {
          ...d,
          reviews: [
            ...d.reviews.filter(
              (r) => !(r.student_profile_id === review.student_profile_id && r.tutor_id === review.tutor_id),
            ),
            review,
          ],
        },
    );
  }

  // Rows share one busy slot: a finished action clears it only if no newer
  // action on another row has taken it since.
  const releaseBusy = (id: string) => setBusyId((current) => (current === id ? null : current));

  async function cancel(id: string) {
    setBusyId(id);
    setError(null);
    setLoadError(null);
    try {
      await setBookingStatus(id, 'cancelled');
      await reload();
    } catch {
      setError('הביטול נכשל. ייתכן שעבר מועד הביטול.');
    } finally {
      releaseBusy(id);
    }
  }

  async function startMoving(booking: Booking) {
    if (moving?.booking.id === booking.id) {
      setMoving(null);
      return;
    }
    if (!booking.tutor_id) return;
    setBusyId(booking.id);
    try {
      const [tutor, calendar] = await Promise.all([getTutor(booking.tutor_id), getCalendar(booking.tutor_id)]);
      if (tutor) setMoving({ booking, tutor, calendar });
    } catch {
      setError('לא הצלחנו לטעון את המועדים הפנויים');
    } finally {
      releaseBusy(booking.id);
    }
  }

  function toggle(id: string) {
    setExpandedId((open) => (open === id ? null : id));
    if (moving?.booking.id === id) setMoving(null);
  }

  const loadErrorState = family.failed ? (
    <ErrorState message="לא הצלחנו לטעון את פרטי המשפחה" onRetry={() => void family.refresh()} />
  ) : loadError ? (
    <ErrorState
      message={loadError}
      onRetry={() => {
        setLoadError(null);
        void reload();
      }}
    />
  ) : null;

  const switcher = (
    <StudentSwitcher
      label="השיעורים של"
      profiles={family.profiles}
      selectedId={profileId}
      onSelect={(id) => {
        setExpandedId(null);
        family.select(id);
      }}
    />
  );

  if (!data || !now) {
    return (
      <Screen summary={loadErrorState ? undefined : <NextLessonSkeleton />}>
        {familyReady ? switcher : null}
        {loadErrorState ?? (
          <View role="progressbar" aria-label="טוענים את השיעורים" style={styles.list}>
            {[0, 1, 2].map((i) => (
              <BookingCardSkeleton key={i} />
            ))}
          </View>
        )}
      </Screen>
    );
  }

  const { bookings, payments, reviews } = data;
  const isUpcoming = (b: Booking) => ACTIVE_STATUSES.includes(b.status) && Date.parse(b.ends_at) > now.getTime();
  const upcoming = bookings
    .filter(isUpcoming)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const past = bookings.filter((b) => !isUpcoming(b)).reverse();
  const reminder = upcomingReminder(bookings, now);
  // One review per profile and tutor: the form shows on the latest eligible lesson only.
  const targets = reviewTargets(past, reviews, now);

  const renderUpcoming = (b: Booking) => {
    const changeable = canStudentCancel(b.starts_at, b.cancel_window_hours, now);
    // The picker shows only while the booking can still be moved (live clock).
    const pickerOpen = changeable && moving?.booking.id === b.id;
    const lessonType = pickerOpen ? moving.calendar.lessonTypes.find((t) => t.id === b.lesson_type_id) : undefined;
    return (
      <BookingCard
        booking={b}
        expanded={expandedId === b.id}
        onToggle={() => toggle(b.id)}
        persistent={b.status === 'confirmed' ? <AddToCalendar booking={b} viewer="student" /> : null}>
        {b.status === 'confirmed' && b.tutor_id ? <Contact booking={b} payment={payments[b.tutor_id]} /> : null}
        <View style={ui.row}>
          {b.lesson_type_id ? (
            <Button
              title={pickerOpen ? 'סגירה' : 'העברה למועד אחר'}
              variant="secondary"
              onPress={() => startMoving(b)}
              disabled={!changeable}
              busy={busyId === b.id}
            />
          ) : null}
          <Button
            title="ביטול השיעור"
            variant="destructive"
            onPress={() => cancel(b.id)}
            disabled={!changeable || busyId === b.id}
          />
        </View>
        {changeable ? null : (
          <Text style={ui.muted}>
            אפשר לבטל או להעביר עד {b.cancel_window_hours} שעות לפני השיעור. לשינוי יש לפנות למורה.
          </Text>
        )}
        {pickerOpen && lessonType ? (
          <SlotPicker
            tutorId={moving.tutor.id}
            settings={moving.tutor}
            lessonType={lessonType}
            rules={moving.calendar.rules}
            timeOff={moving.calendar.timeOff}
            excludeStart={b.starts_at}
            onSelect={(start) => router.push({ pathname: '/book', params: { start, reschedule: b.id } })}
          />
        ) : null}
      </BookingCard>
    );
  };

  // Confirmed lessons keep payment and contact details after they end.
  const renderPast = (b: Booking) => {
    const target = targets.get(b.id);
    const details = b.status === 'confirmed' || !!target;
    return (
      <BookingCard
        booking={b}
        hint={target && !target.existing ? 'אפשר לדרג ★' : undefined}
        expanded={details && expandedId === b.id}
        onToggle={details ? () => toggle(b.id) : undefined}>
        {b.status === 'confirmed' && b.tutor_id ? <Contact booking={b} payment={payments[b.tutor_id]} /> : null}
        {target ? (
          <ReviewForm
            studentProfileId={target.studentProfileId}
            tutorId={target.tutorId}
            existing={target.existing}
            onSaved={markReviewed}
          />
        ) : null}
      </BookingCard>
    );
  };

  const list = tab === 'upcoming' ? upcoming : past;

  return (
    <Screen
      summary={
        <NextLesson
          next={upcoming[0]}
          onPress={() => {
            setTab('upcoming');
            setExpandedId(upcoming[0].id);
          }}
        />
      }>
      {switcher}
      {reminder ? (
        <LessonReminder
          booking={reminder}
          viewer="student"
          now={now}
          onPress={() => {
            setTab('upcoming');
            setExpandedId(reminder.id);
          }}
        />
      ) : null}
      <Segmented
        label="השיעורים שלי"
        options={[
          {
            value: 'upcoming',
            label: upcoming.length ? `קרובים (${upcoming.length})` : 'קרובים',
          },
          {
            value: 'past',
            label: past.length ? `עברו (${past.length})` : 'עברו',
          },
        ]}
        value={tab}
        onChange={setTab}
      />
      {loadErrorState}
      {error ? <Text style={ui.error}>{error}</Text> : null}
      {list.length === 0 ? (
        tab === 'upcoming' ? (
          <EmptyState
            title="אין שיעורים קרובים."
            hint="בוחרים מורה, רואים מועדים פנויים וקובעים שיעור בכמה הקשות."
            action={browseAction}
          />
        ) : (
          <EmptyState
            title="אין עדיין שיעורים קודמים."
            hint="שיעורים שהסתיימו או בוטלו יופיעו כאן."
            action={browseAction}
          />
        )
      ) : null}
      <View style={styles.list}>
        {list.map((b, i) => (
          <Enter key={`${tab}-${b.id}`} index={i}>
            {tab === 'upcoming' ? renderUpcoming(b) : renderPast(b)}
          </Enter>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  next: {
    minHeight: 72,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.onBrandFill,
    borderWidth: 1,
    borderColor: colors.onBrandBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  nextText: { flex: 1, gap: 2, alignItems: 'flex-start' },
  nextLabel: {
    ...type.small,
    color: colors.onBrandMuted,
    alignSelf: 'stretch',
  },
  nextWhen: {
    ...type.label,
    fontWeight: fonts.bold,
    color: colors.onPrimary,
    alignSelf: 'stretch',
  },
  nextChevron: { ...type.heading, color: colors.onBrandMuted },
  skeletonNextLabel: { width: 80, height: 12 },
  skeletonNextWhen: { width: 200, height: 18, marginTop: space.xs },
  list: { gap: space.md },
  panel: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  panelTitle: { ...type.label, fontWeight: fonts.bold, color: colors.text },
  start: { alignItems: 'flex-start', gap: space.sm },
});
