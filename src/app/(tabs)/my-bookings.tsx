import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { BookingCard, BookingCardSkeleton } from '@/components/BookingCard';
import { AddToCalendar, LessonReminder } from '@/components/LessonExtras';
import { Button } from '@/components/Button';
import { Chip, ChoiceRow } from '@/components/Chip';
import { ConfirmCancelSheet } from '@/components/ConfirmCancelSheet';
import { Enter } from '@/components/Enter';
import { ListItem } from '@/components/ListItem';
import { ContactBlock } from '@/components/ContactBlock';
import { ContentActions } from '@/components/ContentActions';
import { Field } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { MoveLessonSheet } from '@/components/MoveLessonSheet';
import { PressableScale } from '@/components/PressableScale';
import { ScreenShell } from '@/components/ScreenShell';
import { AutoHideNotice } from '@/components/AutoHideNotice';
import { Banner } from '@/components/Section';
import { Segmented } from '@/components/Segmented';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Skeleton, useShimmer } from '@/components/Skeleton';
import { FindProButton } from '@/components/FindProButton';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import {
  getCalendar,
  getTutor,
  listBlockedIds,
  listBlockerIds,
  listBookings,
  listMyReviews,
  listTutorPrivate,
  upsertReview,
  type Booking,
  type BookingResult,
  type Calendar,
  type TutorPrivate,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  ACTIVE_STATUSES,
  canStudentCancel,
  closedChangeNotice,
  jerusalemDay,
  paymentLines,
  paymentLinkTitle,
  proDefinite,
  reschedulePendingCopy,
  REVIEW_MAX,
  reviewTargets,
  sameSlotNextWeek,
  upcomingReminder,
  type MyReview,
  type PaymentLines,
  type Tutor,
} from '@/lib/domain';
import { useAccount } from '@/lib/account';
import { formatDayLabel, formatTime, formatTimeRange } from '@/lib/format';
import { CONTACT_FORBIDDEN_MESSAGE } from '@/lib/moderation';
import { copyText, type ShareResult } from '@/lib/share';
import { useNow } from '@/lib/useNow';

export default function MyBookings() {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <Screen>
        <LoadingState label="טוענים את השיעורים" />
      </Screen>
    );
  }
  if (!session) {
    return (
      <Screen>
        <SignInPrompt message="כדי לראות את השיעורים שלך יש להתחבר." next="/my-bookings" />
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
  // Tutors the caller blocked. Separate from people who blocked the caller.
  blockedTutorIds: ReadonlySet<string>;
  blockedByTutorIds: ReadonlySet<string>;
};

async function fetchData(profileId: string | null): Promise<Data> {
  const [bookings, reviews, blocked, blockedBy] = await Promise.all([
    profileId ? listBookings({ studentProfileId: profileId }) : [],
    listMyReviews(),
    listBlockedIds(),
    listBlockerIds(),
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
    blockedTutorIds: new Set(blocked),
    blockedByTutorIds: new Set(blockedBy),
  };
}

function PaymentBlock({ info, subjects }: { info: PaymentLines; subjects: string[] | null | undefined }) {
  const [copyResult, setCopyResult] = useState<ShareResult>(null);

  async function copyPhone() {
    if (!info.copyPhone) return;
    setCopyResult(null);
    setCopyResult((await copyText(info.copyPhone)) ? 'copied' : 'failed');
  }

  return (
    <View style={styles.start}>
      <Text style={styles.panelTitle}>תשלום</Text>
      {info.methodLines.map((line) => (
        <Text key={line} style={ui.text}>
          {line}
        </Text>
      ))}
      {info.cashLine ? <Text style={ui.text}>{info.cashLine}</Text> : null}
      {info.copyPhone ? (
        <View style={styles.start}>
          <Button title="העתקת המספר" variant="secondary" onPress={() => void copyPhone()} />
          {copyResult === 'copied' ? <Text style={ui.text}>המספר הועתק</Text> : null}
          {copyResult === 'failed' ? <Text style={ui.error}>ההעתקה נכשלה. נסו שוב.</Text> : null}
        </View>
      ) : null}
      {info.paymentUrl ? (
        <Button title={paymentLinkTitle(subjects)} onPress={() => void Linking.openURL(info.paymentUrl!).catch(() => undefined)} />
      ) : null}
    </View>
  );
}

// Payment (confirmed bookings only) and the tutor's public contact, which is
// null once the tutor is no longer listed.
function Contact({
  booking,
  payment,
  quiet,
}: {
  booking: Booking;
  payment?: TutorPrivate;
  quiet: boolean;
}) {
  if (quiet) return <Text style={ui.muted}>{CONTACT_FORBIDDEN_MESSAGE}</Text>;
  const tutor = booking.tutors;
  const info = payment ? paymentLines(payment) : null;
  const showPayment = info?.showPanel ?? false;
  const hasContact = tutor && !tutor.is_demo && (tutor.phone || tutor.email || tutor.whatsapp);
  if (!showPayment && !hasContact) return null;
  return (
    <View style={styles.panel}>
      {info && showPayment ? <PaymentBlock info={info} subjects={tutor?.subjects} /> : null}
      {tutor && !tutor.is_demo ? <ContactBlock contact={tutor} /> : null}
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
      <ChoiceRow label="דירוג">
        {[1, 2, 3, 4, 5].map((n) => (
          <Chip kind="radio" key={n} label={`${n} ★`} selected={rating === n} onPress={() => setRating(n)} />
        ))}
      </ChoiceRow>
      <Field
        label="כמה מילים (לא חובה)"
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={REVIEW_MAX}
        hint={`${body.trim().length}/${REVIEW_MAX}`}
      />
      {error ? (
        <Text role="alert" accessibilityLiveRegion="polite" style={ui.error}>
          {error}
        </Text>
      ) : null}
      {saved ? (
        <Text role="status" accessibilityLiveRegion="polite" style={ui.muted}>
          הביקורת נשמרה.
        </Text>
      ) : null}
      <Button title={existing ? 'שמירת השינויים' : 'שליחת ביקורת'} onPress={submit} busy={busy} />
    </View>
  );
}

type MoveLoad = { tutor: Tutor; calendar: Calendar };
type SheetMount = { booking: Booking; open: boolean; session: number };
type Tab = 'upcoming' | 'past';

function Screen({
  summary,
  onRefresh,
  children,
}: {
  summary?: ReactNode;
  onRefresh?: () => Promise<void>;
  children?: ReactNode;
}) {
  return (
    <ScreenShell title="השיעורים שלי" summary={summary} back={null} onRefresh={onRefresh}>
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

// "השיעור הבא" with its day, time and tutor; tapping opens its card. Nothing
// without one: the list below shows the empty state.
function NextLesson({ next, onPress }: { next: Booking | undefined; onPress: () => void }) {
  if (!next) return null;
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
      <Icon name="chevron-back" size={18} color={colors.onBrandMuted} />
    </PressableScale>
  );
}

function StudentBookings() {
  const account = useAccount();
  const profileId = account.profileId;
  const accountReady = !account.loading && !account.failed;
  const [loaded, setData] = useState<Data | null>(null);
  // Bookings loaded for another account are never shown.
  const data = accountReady && loaded?.profileId === profileId ? loaded : null;
  // Fetch failures (retryable via reload) apart from failed actions.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  // Only the newest fetch (focus or reload) may update data or the load error.
  const latest = useRef(0);
  const moveRequest = useRef(0);
  const sheetSession = useRef(0);
  const [moving, setMoving] = useState<SheetMount | null>(null);
  const [moveLoad, setMoveLoad] = useState<MoveLoad | null>(null);
  const [cancel, setCancel] = useState<SheetMount | null>(null);
  const [tab, setTab] = useState<Tab>('upcoming');
  // Mount the past list on first visit, then keep it hidden instead of
  // unmounting it, so a tab change does not exit every upcoming lesson.
  const [pastSeen, setPastSeen] = useState(false);
  if (tab === 'past' && !pastSeen) setPastSeen(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const now = useNow();

  const silentReload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const next = await fetchData(profileId);
      if (request !== latest.current) return;
      setData(next);
      setLoadError(null);
    } catch {
      if (request === latest.current) setLoadError('לא הצלחנו לרענן את השיעורים');
    }
  }, [profileId]);

  // Refetch on every focus without clearing the list; open sheets close.
  useFocusEffect(
    useCallback(() => {
      if (!accountReady) return;
      const request = ++latest.current;
      setMoving((m) => (m ? { ...m, open: false } : null));
      setMoveLoad(null);
      setCancel((c) => (c ? { ...c, open: false } : null));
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
    }, [accountReady, profileId]),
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

  function openMove(booking: Booking) {
    if (!booking.tutor_id) return;
    setSuccessBanner(null);
    setError(null);
    const request = ++moveRequest.current;
    setMoving({ booking, open: true, session: ++sheetSession.current });
    setMoveLoad(null);
    const tutorId = booking.tutor_id;
    Promise.all([getTutor(tutorId), getCalendar(tutorId)])
      .then(([tutor, calendar]) => {
        if (request !== moveRequest.current) return;
        if (!tutor) {
          setMoving((m) => (m ? { ...m, open: false } : null));
          setMoveLoad(null);
          setError('לא הצלחנו לטעון את המועדים הפנויים');
          return;
        }
        setMoveLoad({ tutor, calendar });
      })
      .catch(() => {
        if (request !== moveRequest.current) return;
        setMoving((m) => (m ? { ...m, open: false } : null));
        setMoveLoad(null);
        setError('לא הצלחנו לטעון את המועדים הפנויים');
      });
  }

  function onMoved(booking: Booking, result: BookingResult, startsAt: string, minutes: number) {
    const endsAt = new Date(Date.parse(startsAt) + minutes * 60_000).toISOString();
    setData(
      (d) =>
        d && {
          ...d,
          bookings: d.bookings.map((b) =>
            b.id === booking.id
              ? { ...b, id: result.booking_id, starts_at: startsAt, ends_at: endsAt, status: result.booking_status }
              : b,
          ),
        },
    );
    setExpandedId(null);
    setMoving((m) => (m ? { ...m, open: false } : null));
    setMoveLoad(null);
    setSuccessBanner(
      result.booking_status === 'confirmed'
        ? `השיעור הועבר ל${formatDayLabel(jerusalemDay(new Date(startsAt)))} · ${formatTime(startsAt)}`
        : reschedulePendingCopy(booking.tutors?.subjects),
    );
    void silentReload();
  }

  function onCancelled(id: string) {
    setData(
      (d) =>
        d && {
          ...d,
          bookings: d.bookings.map((b) => (b.id === id ? { ...b, status: 'cancelled' } : b)),
        },
    );
    setExpandedId(null);
    setCancel((c) => (c ? { ...c, open: false } : null));
    setSuccessBanner('השיעור בוטל');
    void silentReload();
  }

  function toggle(id: string) {
    setExpandedId((open) => (open === id ? null : id));
  }

  const loadErrorState = account.failed ? (
    <ErrorState message="לא הצלחנו לטעון את פרטי החשבון" onRetry={() => void account.refresh()} />
  ) : loadError ? (
    <ErrorState
      message={loadError}
      onRetry={() => {
        setLoadError(null);
        void reload();
      }}
    />
  ) : null;


  const moveMinutes =
    moving && moveLoad
      ? moveLoad.calendar.lessonTypes.find((t) => t.id === moving.booking.lesson_type_id)?.minutes ?? 60
      : 60;

  if (!data || !now) {
    return (
      <Screen summary={loadErrorState ? undefined : <NextLessonSkeleton />}>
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

  const { bookings, payments, reviews, blockedTutorIds, blockedByTutorIds } = data;
  const quietTutorIds = new Set([...blockedTutorIds, ...blockedByTutorIds]);

  function setTutorBlocked(tutorId: string, blocked: boolean) {
    setData((d) => {
      if (!d) return d;
      const next = new Set(d.blockedTutorIds);
      if (blocked) next.add(tutorId);
      else next.delete(tutorId);
      return { ...d, blockedTutorIds: next };
    });
  }
  const byId = new Map(bookings.map((b) => [b.id, b]));
  const movedTo = (b: Booking) => (b.rescheduled_to ? byId.get(b.rescheduled_to) : undefined);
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
    return (
      <BookingCard
        booking={b}
        movedTo={movedTo(b)}
        expanded={expandedId === b.id}
        onToggle={() => toggle(b.id)}
        persistent={
          <>
            <View style={styles.actions}>
              {b.status === 'confirmed' ? <AddToCalendar grow booking={b} viewer="student" /> : null}
              {b.lesson_type_id ? (
                <Button
                  title="שינוי מועד"
                  accessibilityLabel="שינוי מועד"
                  variant="secondary"
                  grow
                  onPress={() => openMove(b)}
                  disabled={!changeable}
                />
              ) : null}
              <Button
                title="ביטול"
                accessibilityLabel="ביטול השיעור"
                variant="destructive"
                grow
                onPress={() => {
                  setSuccessBanner(null);
                  setCancel({ booking: b, open: true, session: ++sheetSession.current });
                }}
                disabled={!changeable}
              />
            </View>
            {changeable ? null : <Text style={ui.muted}>{closedChangeNotice(b.cancel_window_hours)}</Text>}
          </>
        }>
        {b.status === 'confirmed' && b.tutor_id ? (
          <Contact booking={b} payment={payments[b.tutor_id]} quiet={quietTutorIds.has(b.tutor_id)} />
        ) : null}
        <ContentActions
          report={b.note.trim() ? { targetType: 'booking', targetId: b.id } : null}
          block={b.tutor_id ? { kind: 'booking', bookingId: b.id } : null}
          initiallyBlocked={b.tutor_id !== null && blockedTutorIds.has(b.tutor_id)}
          returnTo="/my-bookings"
          onBlocked={() => {
            if (b.tutor_id) setTutorBlocked(b.tutor_id, true);
          }}
          onUnblocked={() => {
            if (b.tutor_id) setTutorBlocked(b.tutor_id, false);
          }}
        />
      </BookingCard>
    );
  };

  const bookAgain = (b: Booking) => {
    if (!b.tutor_id || !b.lesson_type_id) return;
    const slot = sameSlotNextWeek(b.starts_at, new Date());
    router.push({
      pathname: '/tutor',
      params: {
        id: b.tutor_id,
        type: b.lesson_type_id,
        ...(slot ? { slot: slot.toISOString() } : {}),
      },
    });
  };

  // Confirmed lessons keep payment and contact details after they end.
  const renderPast = (b: Booking) => {
    const target = targets.get(b.id);
    const again = !!(b.tutor_id && b.lesson_type_id && b.tutors);
    const details = b.status === 'confirmed' || !!target || again;
    return (
      <BookingCard
        booking={b}
        movedTo={movedTo(b)}
        hint={target && !target.existing ? 'אפשר לדרג ★' : undefined}
        expanded={details && expandedId === b.id}
        onToggle={details ? () => toggle(b.id) : undefined}>
        {b.status === 'confirmed' && b.tutor_id ? (
          <Contact booking={b} payment={payments[b.tutor_id]} quiet={quietTutorIds.has(b.tutor_id)} />
        ) : null}
        <ContentActions
          report={b.note.trim() ? { targetType: 'booking', targetId: b.id } : null}
          block={b.tutor_id ? { kind: 'booking', bookingId: b.id } : null}
          initiallyBlocked={b.tutor_id !== null && blockedTutorIds.has(b.tutor_id)}
          returnTo="/my-bookings"
          onBlocked={() => {
            if (b.tutor_id) setTutorBlocked(b.tutor_id, true);
          }}
          onUnblocked={() => {
            if (b.tutor_id) setTutorBlocked(b.tutor_id, false);
          }}
        />
        {target ? (
          <ReviewForm
            studentProfileId={target.studentProfileId}
            tutorId={target.tutorId}
            existing={target.existing}
            onSaved={markReviewed}
          />
        ) : null}
        {again ? <Button title="לקבוע שוב" variant="secondary" onPress={() => bookAgain(b)} /> : null}
      </BookingCard>
    );
  };

  const list = tab === 'upcoming' ? upcoming : past;

  return (
    <Screen
      onRefresh={silentReload}
      summary={
        <NextLesson
          next={upcoming[0]}
          onPress={() => {
            setTab('upcoming');
            setExpandedId(upcoming[0].id);
          }}
        />
      }>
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
      {successBanner ? (
        <AutoHideNotice noticeKey={successBanner} onHide={() => setSuccessBanner(null)}>
          <Enter>
            <Banner tone="success" message={successBanner} />
          </Enter>
        </AutoHideNotice>
      ) : null}
      {error ? (
        <Text role="alert" accessibilityLiveRegion="polite" style={ui.error}>
          {error}
        </Text>
      ) : null}
      {list.length === 0 ? (
        tab === 'upcoming' ? (
          <EmptyState
            title="אין שיעורים קרובים."
            action={<FindProButton />}
          />
        ) : (
          <EmptyState
            title="אין עדיין שיעורים קודמים."
            action={<FindProButton />}
          />
        )
      ) : null}
      {/* Both lists stay mounted. Switching tabs hides one instead of
          unmounting it, so the exit animation runs only when a lesson leaves
          (a cancel), not when the segment changes. */}
      <View
        style={[styles.list, tab !== 'upcoming' && styles.hiddenList]}
        aria-hidden={tab !== 'upcoming'}
        accessibilityElementsHidden={tab !== 'upcoming'}
        importantForAccessibility={tab === 'upcoming' ? 'auto' : 'no-hide-descendants'}
        pointerEvents={tab === 'upcoming' ? 'auto' : 'none'}>
        {upcoming.map((b, i) => (
          <ListItem key={b.id}>
            <Enter index={i}>{renderUpcoming(b)}</Enter>
          </ListItem>
        ))}
      </View>
      {pastSeen ? (
        <View
          style={[styles.list, tab !== 'past' && styles.hiddenList]}
          aria-hidden={tab !== 'past'}
          accessibilityElementsHidden={tab !== 'past'}
          importantForAccessibility={tab === 'past' ? 'auto' : 'no-hide-descendants'}
          pointerEvents={tab === 'past' ? 'auto' : 'none'}>
          {past.map((b, i) => (
            <ListItem key={b.id}>
              <Enter index={i}>{renderPast(b)}</Enter>
            </ListItem>
          ))}
        </View>
      ) : null}
      {moving ? (
        <MoveLessonSheet
          key={moving.session}
          open={moving.open}
          onClose={() => {
            setMoving((m) => (m ? { ...m, open: false } : null));
            setMoveLoad(null);
          }}
          booking={moving.booking}
          tutor={moveLoad?.tutor ?? null}
          calendar={moveLoad?.calendar ?? null}
          onMoved={(result, startsAt) => onMoved(moving.booking, result, startsAt, moveMinutes)}
        />
      ) : null}
      {cancel ? (
        <ConfirmCancelSheet
          key={cancel.session}
          open={cancel.open}
          onClose={() => setCancel((c) => (c ? { ...c, open: false } : null))}
          booking={cancel.booking}
          partyName={cancel.booking.tutors?.display_name ?? proDefinite(cancel.booking.tutors?.subjects)}
          onCancelled={() => onCancelled(cancel.booking.id)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'stretch', gap: space.sm },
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
  skeletonNextLabel: { width: 80, height: 12 },
  skeletonNextWhen: { width: 200, height: 18, marginTop: space.xs },
  list: { gap: space.md },
  hiddenList: { display: 'none' },
  panel: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  panelTitle: { ...type.label, fontWeight: fonts.bold, color: colors.text },
  start: { alignItems: 'flex-start', gap: space.sm },
});
