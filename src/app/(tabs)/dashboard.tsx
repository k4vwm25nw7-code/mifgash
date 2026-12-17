import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { BookingCard, BookingCardSkeleton } from '@/components/BookingCard';
import { Button } from '@/components/Button';
import { Enter } from '@/components/Enter';
import { ListItem } from '@/components/ListItem';
import { LinkCard } from '@/components/LinkCard';
import { PressableScale } from '@/components/PressableScale';
import { slop, TouchSlop } from '@/components/TouchSlop';
import { ScreenShell } from '@/components/ScreenShell';
import { AutoHideNotice } from '@/components/AutoHideNotice';
import { Banner, Section } from '@/components/Section';
import { Segmented } from '@/components/Segmented';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Skeleton, useShimmer } from '@/components/Skeleton';
import { ConfirmCancelSheet } from '@/components/ConfirmCancelSheet';
import { ContentActions } from '@/components/ContentActions';
import { LessonNoteSheet } from '@/components/LessonNoteSheet';
import { MoveLessonSheet } from '@/components/MoveLessonSheet';
import { MoveOccurrenceSheet } from '@/components/MoveOccurrenceSheet';
import { OccurrenceCard } from '@/components/OccurrenceCard';
import { WhatsAppDraftButton, WhatsAppDraftRow } from '@/components/WhatsAppDraftButton';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { WeekCalendar } from '@/components/WeekCalendar';
import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import { AddToCalendar, LessonReminder, MonthStats, PaymentToggle } from '@/components/LessonExtras';
import {
  getCalendar,
  getTutor,
  getTutorRejectionReason,
  listBookingMarks,
  listBookings,
  listLessonEntries,
  listLessonMarks,
  listLessonSeries,
  listTutorStudents,
  saveLessonNote,
  setBookingPaid,
  setBookingStatus,
  setLessonMark,
  setSeriesOccurrence,
  type Booking,
  type BookingMark,
  type BookingResult,
  type Calendar,
  type LessonMarkRow,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  ACTIVE_STATUSES,
  addDays,
  availabilitySetupTitle,
  bookingStudentName,
  canTransition,
  expandSeries,
  hiddenFromSearch,
  mapLessonError,
  occurrenceBlocked,
  reschedulePendingCopy,
  shareProfileLinkHint,
  israelMonth,
  jerusalemDay,
  lessonHistory,
  lowPunchCards,
  monthBounds,
  shiftMonth,
  shortTutorUrl,
  shownLessonMark,
  tutorMonthStats,
  type UnmarkedMonthLesson,
  upcomingReminder,
  weekdayOf,
  type BookingStatus,
  type BusyRange,
  type LessonEntry,
  type LessonMark,
  type LessonSeries,
  type Occurrence,
  type Tutor,
  type TutorStudent,
} from '@/lib/domain';
import { formatDayLabel, formatTime, formatTimeRange } from '@/lib/format';
import { publicBase, usePublicOrigin } from '@/lib/publicUrl';
import { copyText, shareLink, type ShareResult } from '@/lib/share';
import { useNow } from '@/lib/useNow';
import { weeklySummary, weeklySummaryHint } from '@/lib/weeklySummary';
import {
  contactPhone,
  occurrenceActionDraft,
  reminderDraft,
  weeklySlot,
  type WhatsAppDraftInput,
} from '@/lib/whatsappDraft';

const STATUS_COPY = {
  pending: 'הפרופיל ממתין לאישור מנהל.',
  approved: 'הפרופיל מאושר ומוצג בחיפוש.',
  rejected: 'הפרופיל לא אושר.',
} as const;
const HIDDEN_SUBTITLE = 'הפרופיל מאושר, אבל עדיין לא מוצג בחיפוש.';
const HIDDEN_NOTICE = 'הפרופיל לא מוצג בחיפוש עד שיוגדרו סוגי שיעור ושעות פנויות.';

// Regular students and their weekly lessons (private to the tutor).
type Regular = {
  students: TutorStudent[];
  series: LessonSeries[];
  entries: LessonEntry[];
  marks: LessonMarkRow[];
};
type Data =
  | { tutor: null }
  | {
      tutor: Tutor;
      bookings: Booking[];
      bookingMarks: BookingMark[];
      calendar: Calendar;
      rejectionReason: string | null;
      regular: Regular;
    };
type SheetMount = { booking: Booking; open: boolean; session: number };
type OccurrenceMount = { occurrence: Occurrence; open: boolean; session: number };
type DayItem =
  | { kind: 'booking'; key: string; start: string; booking: Booking }
  | { kind: 'lesson'; key: string; start: string; occurrence: Occurrence };
type DraftFollowUp = { key: string; studentId: string; draft: WhatsAppDraftInput };

const occurrenceKey = (o: Occurrence) => `${o.seriesId}|${o.day}`;

// The profile first: without one there is no calendar to load.
async function fetchData(tutorId: string): Promise<Data> {
  const tutor = await getTutor(tutorId);
  if (!tutor) return { tutor: null };
  const [bookings, bookingMarks, calendar, rejectionReason, students, series, entries] = await Promise.all([
    listBookings({ tutorId }),
    listBookingMarks(tutorId),
    getCalendar(tutorId),
    tutor.status === 'rejected' ? getTutorRejectionReason(tutorId) : Promise.resolve(null),
    listTutorStudents(tutorId),
    listLessonSeries({ tutorId }),
    listLessonEntries({ tutorId }),
  ]);
  const marks = await listLessonMarks(series.map((s) => s.id));
  return { tutor, bookings, bookingMarks, calendar, rejectionReason, regular: { students, series, entries, marks } };
}

const toProfile = () => router.push('/become-tutor');

function Shell({
  subtitle,
  onRefresh,
  children,
}: {
  subtitle?: string;
  onRefresh?: () => Promise<void>;
  children: ReactNode;
}) {
  return (
    <ScreenShell title="לוח ניהול" subtitle={subtitle} back={null} onRefresh={onRefresh}>
      {children}
    </ScreenShell>
  );
}

// Same footprint as the students link, a pending card and the week grid.
function DashboardSkeleton() {
  const shimmer = useShimmer();
  return (
    <LoadingState label="טוענים את היומן">
      <Skeleton shimmer={shimmer} style={styles.skeletonLink} />
      <BookingCardSkeleton />
      <Skeleton shimmer={shimmer} style={styles.skeletonWeek} />
    </LoadingState>
  );
}

// Heading above a list of lessons.
function ListTitle({ children }: { children: string }) {
  return (
    <Text role="heading" aria-level={2} style={styles.listTitle}>
      {children}
    </Text>
  );
}

export default function Dashboard() {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <Shell>
        <DashboardSkeleton />
      </Shell>
    );
  }
  if (!session) {
    return (
      <Shell>
        <SignInPrompt message="כדי לראות את לוח הניהול יש להתחבר." />
      </Shell>
    );
  }
  // Keyed by user so switching accounts drops the previous user's private data.
  return <TutorDashboard key={session.user.id} userId={session.user.id} />;
}

function TutorDashboard({ userId }: { userId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [view, setView] = useState<'day' | 'week' | 'history'>('week');
  // Mount the day list on first visit, then keep it mounted while hidden so
  // leaving the day does not exit every row. The first visit still plays enter.
  const [daySeen, setDaySeen] = useState(false);
  if (view === 'day' && !daySeen) setDaySeen(true);
  // null means today; set by navigation.
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  // 0 is the current Israel month. The summary can move back, not ahead.
  const [monthOffset, setMonthOffset] = useState(0);
  // Fetch failures apart from failed actions.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [draftFollowUp, setDraftFollowUp] = useState<DraftFollowUp | null>(null);
  // Only the newest fetch may update data or the load error.
  const latest = useRef(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const sheetSession = useRef(0);
  const [moving, setMoving] = useState<SheetMount | null>(null);
  const [cancel, setCancel] = useState<SheetMount | null>(null);
  const [moveLesson, setMoveLesson] = useState<OccurrenceMount | null>(null);
  const [noteLesson, setNoteLesson] = useState<OccurrenceMount | null>(null);
  const clock = useNow();
  const origin = usePublicOrigin();

  const silentReload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const loaded = await fetchData(userId);
      if (request === latest.current) {
        setData(loaded);
        setLoadError(null);
      }
    } catch {
      if (request === latest.current) setLoadError('לא הצלחנו לרענן את היומן');
    }
  }, [userId]);

  const load = useCallback(() => {
    const request = ++latest.current;
    setMoving((m) => (m ? { ...m, open: false } : null));
    setCancel((c) => (c ? { ...c, open: false } : null));
    setMoveLesson((m) => (m ? { ...m, open: false } : null));
    setNoteLesson((m) => (m ? { ...m, open: false } : null));
    fetchData(userId).then(
      (loaded) => {
        if (request !== latest.current) return;
        setData(loaded);
        setLoadError(null);
      },
      () => request === latest.current && setLoadError('לא הצלחנו לטעון את היומן'),
    );
  }, [userId]);

  // Refetch on every focus; an open sheet closes because its booking may have moved.
  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        latest.current++;
      };
    }, [load]),
  );
  const retry = () => {
    setLoadError(null);
    load();
  };

  if (!data || !clock) {
    return (
      <Shell>
        {loadError ? <ErrorState message={loadError} onRetry={retry} /> : <DashboardSkeleton />}
      </Shell>
    );
  }
  if (!data.tutor) {
    return (
      <Shell>
        <EmptyState
          title="עדיין אין לך פרופיל מקצועי."
          hint="ממלאים פרופיל, ואחרי אישור מנהל תלמידים יכולים לקבוע אצלך שיעורים."
          action={{ title: 'הצטרפות כבעלי מקצוע', onPress: toProfile, primary: true }}
        />
      </Shell>
    );
  }
  const { tutor, bookings, bookingMarks: bookingMarkRows, calendar, rejectionReason, regular } = data;
  const bookingMarks = new Map(bookingMarkRows.map((m) => [m.booking_id, m.mark]));
  const lessonMarks = new Map(regular.marks.map((m) => [`${m.series_id}|${m.occurrence_day}`, m.mark]));
  const today = jerusalemDay(clock);
  const selectedDay = chosenDay ?? today;
  const shareUrl = data.tutor && origin ? shortTutorUrl(origin, publicBase(), data.tutor.id) : '';
  const reminder = upcomingReminder(bookings, clock);
  const history = lessonHistory(bookings, clock);

  const weekStart = addDays(selectedDay, -weekdayOf(selectedDay));
  const now = clock.getTime();
  const byId = new Map(bookings.map((b) => [b.id, b]));
  const movedTo = (b: Booking) => (b.rescheduled_to ? byId.get(b.rescheduled_to) : undefined);
  const pending = bookings.filter((b) => b.status === 'pending' && Date.parse(b.starts_at) > now);
  const dayBookings = bookings.filter((b) => jerusalemDay(new Date(b.starts_at)) === selectedDay);

  // Former students' lessons are hidden here and free on the server.
  const studentById = new Map(regular.students.map((s) => [s.id, s]));
  const seriesById = new Map(regular.series.map((s) => [s.id, s]));
  const liveSeries = regular.series.filter((s) => studentById.get(s.tutor_student_id)?.active);
  const occurrencesIn = (from: string, to: string) =>
    expandSeries(liveSeries, regular.entries, calendar.timeOff, from, to);
  const weekOccurrences = occurrencesIn(weekStart, addDays(weekStart, 6))
    .filter((o) => !o.cancelled)
    .map((o) => ({ key: occurrenceKey(o), start: o.start, end: o.end, label: studentById.get(o.studentId)?.name ?? '' }));
  const dayItems: DayItem[] = [
    ...dayBookings.map((b): DayItem => ({ kind: 'booking', key: b.id, start: b.starts_at, booking: b })),
    ...occurrencesIn(selectedDay, selectedDay).map(
      (o): DayItem => ({ kind: 'lesson', key: occurrenceKey(o), start: o.start, occurrence: o }),
    ),
  ].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const studentName = (o: Occurrence) => studentById.get(o.studentId)?.name ?? '';
  const phoneFor = (studentId: string) => contactPhone(studentById.get(studentId));
  const actionDraftFor = (o: Occurrence) => {
    const series = seriesById.get(o.seriesId);
    const previous = o.moved && series ? weeklySlot(o.day, series.start_min, series.minutes) : null;
    return occurrenceActionDraft(
      {
        studentName: studentName(o),
        start: o.start,
        end: o.end,
        cancelled: o.cancelled,
        moved: o.moved,
        previousStart: previous?.start,
        previousEnd: previous?.end,
      },
      clock,
    );
  };
  const tomorrowLessons = occurrencesIn(addDays(today, 1), addDays(today, 1)).flatMap((o) => {
    const draft = reminderDraft(
      { studentName: studentName(o), start: o.start, end: o.end, cancelled: o.cancelled },
      clock,
    );
    return draft ? [{ key: occurrenceKey(o), studentId: o.studentId, draft }] : [];
  });
  const lessonTypeName = (o: Occurrence) => {
    const typeId = seriesById.get(o.seriesId)?.lesson_type_id;
    return calendar.lessonTypes.find((t) => t.id === typeId)?.name;
  };

  // Ended lessons of a student who is no longer active still belong to that
  // month. Lessons that have not ended count only while the student is active,
  // matching the week (inactive series are not on the calendar).
  const summaryMonth = shiftMonth(israelMonth(clock), monthOffset);
  const summaryBounds = monthBounds(summaryMonth);
  const activeStudentIds = new Set(regular.students.filter((s) => s.active).map((s) => s.id));
  const monthOccurrences = expandSeries(
    regular.series,
    regular.entries,
    calendar.timeOff,
    summaryBounds.from,
    summaryBounds.to,
  ).filter((o) => activeStudentIds.has(o.studentId) || Date.parse(o.end) <= clock.getTime());
  const monthOccurrenceByKey = new Map(monthOccurrences.map((o) => [occurrenceKey(o), o]));
  const monthStats = tutorMonthStats(
    {
      bookings,
      occurrences: monthOccurrences.map((o) => ({
        seriesId: o.seriesId,
        studentId: o.studentId,
        studentName: studentById.get(o.studentId)?.name ?? '',
        day: o.day,
        start: o.start,
        end: o.end,
        cancelled: o.cancelled,
        lessonTypeId: seriesById.get(o.seriesId)?.lesson_type_id ?? null,
      })),
      bookingMarks,
      lessonMarks,
      prices: new Map(calendar.lessonTypes.map((t) => [t.id, t.price_ils])),
    },
    summaryMonth,
    clock,
  );

  const weekSummary = weeklySummary({
    now: clock,
    rules: calendar.rules,
    timeOff: calendar.timeOff,
    bookings,
    students: regular.students,
    series: regular.series,
    entries: regular.entries,
  });

  // Bookings and other regular lessons around a day, for the move sheet.
  const busyAround =
    (moving: Occurrence) =>
    (day: string): BusyRange[] => [
      ...occurrencesIn(addDays(day, -1), addDays(day, 1))
        .filter((o) => !o.cancelled && occurrenceKey(o) !== occurrenceKey(moving))
        .map((o) => occurrenceBlocked(o, tutor.buffer_min)),
      ...bookings
        .filter((b) => ACTIVE_STATUSES.includes(b.status))
        .map((b) => occurrenceBlocked({ start: b.starts_at, end: b.ends_at }, tutor.buffer_min)),
    ];

  // Rows share one busy slot: a finished action clears it only if no newer
  // action on another row has taken it since.
  const releaseBusy = (id: string) => setBusyId((current) => (current === id ? null : current));

  async function respond(id: string, status: BookingStatus) {
    setBusyId(id);
    setError(null);
    try {
      await setBookingStatus(id, status);
    } catch {
      setError('העדכון נכשל. נסו שוב.');
      releaseBusy(id);
      return;
    }
    // The status is saved; a failed reload only means the list is stale.
    const request = ++latest.current;
    try {
      const loaded = await fetchData(userId);
      if (request === latest.current) {
        setData(loaded);
        setLoadError(null);
      }
    } catch {
      if (request === latest.current) setLoadError('העדכון נשמר, אבל רענון היומן נכשל.');
    } finally {
      releaseBusy(id);
    }
  }

  async function setPaid(id: string, paidVia: LessonMark | null) {
    setBusyId(id);
    setError(null);
    try {
      await setBookingPaid(id, paidVia);
    } catch {
      setError('עדכון התשלום נכשל. נסו שוב.');
      releaseBusy(id);
      return;
    }
    const request = ++latest.current;
    try {
      const loaded = await fetchData(userId);
      if (request === latest.current) {
        setData(loaded);
        setLoadError(null);
      }
    } catch {
      if (request === latest.current) setLoadError('התשלום נשמר, אבל רענון היומן נכשל.');
    } finally {
      releaseBusy(id);
    }
  }

  async function changeOccurrence(
    o: Occurrence,
    change: { cancelled: boolean; movedTo: string | null },
    message: string,
  ) {
    const key = occurrenceKey(o);
    setBusyId(key);
    setError(null);
    setSuccessBanner(null);
    try {
      await setSeriesOccurrence(o.seriesId, o.day, change);
    } catch (e) {
      setError(mapLessonError(e instanceof Error ? e.message : ''));
      releaseBusy(key);
      return;
    }
    if (change.cancelled) {
      setDraftFollowUp({
        key,
        studentId: o.studentId,
        draft: { kind: 'cancel', studentName: studentName(o), start: o.start, end: o.end },
      });
    } else if (change.movedTo === null) {
      setDraftFollowUp((current) => (current?.key === key ? null : current));
    }
    setSuccessBanner(message);
    await silentReload();
    releaseBusy(key);
  }

  function markFromSummary(item: UnmarkedMonthLesson, mark: LessonMark | null) {
    if (item.kind === 'booking' && item.bookingId) {
      void setPaid(item.bookingId, mark);
      return;
    }
    const occurrence = monthOccurrenceByKey.get(item.key);
    if (occurrence) void setOccurrenceMark(occurrence, mark);
  }

  async function setOccurrenceMark(o: Occurrence, mark: LessonMark | null) {
    const key = occurrenceKey(o);
    setBusyId(key);
    setError(null);
    try {
      await setLessonMark(o.seriesId, o.day, mark);
    } catch {
      setError('עדכון הסימון נכשל. נסו שוב.');
      releaseBusy(key);
      return;
    }
    const request = ++latest.current;
    try {
      const loaded = await fetchData(userId);
      if (request === latest.current) {
        setData(loaded);
        setLoadError(null);
      }
    } catch {
      if (request === latest.current) setLoadError('הסימון נשמר, אבל רענון היומן נכשל.');
    } finally {
      releaseBusy(key);
    }
  }

  function lessonActions(o: Occurrence) {
    const key = occurrenceKey(o);
    const upcoming = Date.parse(o.end) > now;
    const busy = busyId === key;
    const openNote = () => setNoteLesson({ occurrence: o, open: true, session: ++sheetSession.current });
    return (
      <View style={ui.row}>
        {upcoming && !o.cancelled ? (
          <Button
            title="ביטול הפעם"
            variant="destructive"
            onPress={() => changeOccurrence(o, { cancelled: true, movedTo: null }, 'השיעור בוטל הפעם')}
            busy={busy}
            disabled={busy}
          />
        ) : null}
        {upcoming && !o.cancelled ? (
          <Button
            title="העברה"
            variant="secondary"
            onPress={() => setMoveLesson({ occurrence: o, open: true, session: ++sheetSession.current })}
            disabled={busy}
          />
        ) : null}
        {upcoming && (o.cancelled || o.moved) ? (
          <Button
            title={o.cancelled ? 'החזרת השיעור' : 'החזרה למועד הקבוע'}
            variant="secondary"
            onPress={() =>
              changeOccurrence(
                o,
                { cancelled: false, movedTo: null },
                o.cancelled ? 'השיעור הוחזר' : 'השיעור הוחזר למועד הקבוע',
              )
            }
            busy={busy}
            disabled={busy}
          />
        ) : null}
        <Button title={o.note ? 'עריכת הערה' : 'הערה'} variant="ghost" onPress={openNote} disabled={busy} />
      </View>
    );
  }

  function lessonExtras(b: Booking) {
    if (b.status !== 'confirmed') return null;
    const upcoming = Date.parse(b.ends_at) > now;
    return (
      <>
        <PaymentToggle
          value={shownLessonMark(b.paid_via, bookingMarks.get(b.id) ?? null)}
          ended={!upcoming}
          onChange={(v) => setPaid(b.id, v)}
          busy={busyId === b.id}
        />
        {upcoming ? <AddToCalendar booking={b} viewer="tutor" /> : null}
      </>
    );
  }

  function occurrenceMark(o: Occurrence) {
    if (o.cancelled || Date.parse(o.end) > now) return null;
    const key = occurrenceKey(o);
    return (
      <PaymentToggle
        value={lessonMarks.get(key) ?? null}
        ended
        onChange={(v) => setOccurrenceMark(o, v)}
        busy={busyId === key}
      />
    );
  }

  // The pending list offers only confirm/decline, so a booking's slot picker
  // opens in one place.
  const actions = (b: Booking, full = true) => {
    const upcoming = full && Date.parse(b.starts_at) > now;
    const movable = upcoming && ACTIVE_STATUSES.includes(b.status) && b.lesson_type_id;
    const lessonType = calendar.lessonTypes.find((t) => t.id === b.lesson_type_id);
    return (
      <>
        <View style={ui.row}>
          {canTransition(b.status, 'confirmed') ? (
            <Button title="אישור" onPress={() => respond(b.id, 'confirmed')} busy={busyId === b.id} />
          ) : null}
          {canTransition(b.status, 'declined') ? (
            <Button
              title="דחייה"
              variant="secondary"
              onPress={() => respond(b.id, 'declined')}
              disabled={busyId === b.id}
            />
          ) : null}
          {full && canTransition(b.status, 'cancelled') ? (
            <Button
              title="ביטול"
              variant="destructive"
              onPress={() => {
                setSuccessBanner(null);
                setCancel({ booking: b, open: true, session: ++sheetSession.current });
              }}
              disabled={busyId === b.id}
            />
          ) : null}
          {movable && lessonType ? (
            <Button
              title="העברה"
              variant="secondary"
              onPress={() => setMoving({ booking: b, open: true, session: ++sheetSession.current })}
            />
          ) : null}
        </View>
        <ContentActions
          report={b.note.trim() ? { targetType: 'booking', targetId: b.id } : null}
          block={{ kind: 'booking', bookingId: b.id }}
          returnTo="/dashboard"
        />
      </>
    );
  };

  function onMoved(booking: Booking, result: BookingResult, startsAt: string) {
    const minutes = calendar.lessonTypes.find((t) => t.id === booking.lesson_type_id)?.minutes ?? 60;
    const endsAt = new Date(Date.parse(startsAt) + minutes * 60_000).toISOString();
    setData((d) => {
      if (!d?.tutor) return d;
      return {
        ...d,
        bookings: d.bookings.map((row) =>
          row.id === booking.id
            ? { ...row, id: result.booking_id, starts_at: startsAt, ends_at: endsAt, status: result.booking_status }
            : row,
        ),
      };
    });
    setMoving((m) => (m ? { ...m, open: false } : null));
    setSuccessBanner(
      result.booking_status === 'confirmed'
        ? `השיעור הועבר ל${formatDayLabel(jerusalemDay(new Date(startsAt)))} · ${formatTime(startsAt)}`
        : reschedulePendingCopy(data?.tutor?.subjects),
    );
    void silentReload();
  }

  function onCancelled(id: string) {
    setData((d) => {
      if (!d?.tutor) return d;
      return {
        ...d,
        bookings: d.bookings.map((row) => (row.id === id ? { ...row, status: 'cancelled' } : row)),
      };
    });
    setCancel((c) => (c ? { ...c, open: false } : null));
    setSuccessBanner('השיעור בוטל');
    void silentReload();
  }

  const step = view === 'week' ? 7 : 1;
  const readiness = { lessonTypes: calendar.lessonTypes.length > 0, hours: calendar.rules.length > 0 };
  const hidden = hiddenFromSearch(tutor.status, readiness);
  const setupTitle = availabilitySetupTitle(readiness);

  return (
    <Shell subtitle={hidden ? HIDDEN_SUBTITLE : STATUS_COPY[tutor.status]} onRefresh={silentReload}>
      {tutor.status === 'rejected' && rejectionReason ? (
        <Banner tone="danger" message={`סיבת הדחייה: ${rejectionReason}`} />
      ) : null}
      {hidden ? <Banner tone="warning" message={HIDDEN_NOTICE} /> : null}
      {setupTitle ? (
        <LinkCard
          title={setupTitle}
          hint="בלי אלה אי אפשר לקבוע אצלך שיעור"
          onPress={() => router.push('/availability')}
        />
      ) : null}
      <LinkCard
        title="הסיכום השבועי"
        hint={weeklySummaryHint(weekSummary)}
        onPress={() => router.push('/weekly-summary')}
      />
      <LinkCard
        title="התלמידים שלי"
        hint="תלמידים קבועים, שיעורים שבועיים והערות"
        onPress={() => router.push('/tutor-students')}
      />
      {shareUrl ? (
        <ShareProfile url={shareUrl} hint={shareProfileLinkHint(tutor.status, hidden)} />
      ) : null}
      <MonthStats
        month={summaryMonth}
        stats={monthStats}
        onPrevious={() => setMonthOffset((n) => n - 1)}
        onNext={() => setMonthOffset((n) => (n < 0 ? n + 1 : n))}
        canNext={monthOffset < 0}
        busyKey={busyId}
        onMark={markFromSummary}
        lowPunches={lowPunchCards(regular.students)}
        onOpenStudent={(studentId) => router.push({ pathname: '/tutor-student', params: { id: studentId } })}
      />
      {reminder ? (
        <LessonReminder
          booking={reminder}
          viewer="tutor"
          now={clock}
          onPress={() => {
            setChosenDay(jerusalemDay(new Date(reminder.starts_at)));
            setView('day');
          }}
        />
      ) : null}
      {loadError ? <ErrorState message={loadError} onRetry={retry} /> : null}
      {successBanner ? (
        <AutoHideNotice noticeKey={successBanner} onHide={() => setSuccessBanner(null)}>
          <Enter>
            <Banner tone="success" message={successBanner} />
          </Enter>
        </AutoHideNotice>
      ) : null}
      {error ? <Banner tone="danger" message={error} /> : null}
      {tomorrowLessons.length > 0 ? (
        <Section title="מחר" hint="טיוטה לוואטסאפ. ההודעה נפתחת מוכנה, והשליחה נשארת אצלך.">
          {tomorrowLessons.map((item) => (
            <WhatsAppDraftRow key={item.key} draft={item.draft} phone={phoneFor(item.studentId)} />
          ))}
        </Section>
      ) : null}
      {draftFollowUp ? (
        <Section
          title={draftFollowUp.draft.kind === 'cancel' ? 'הודעה על הביטול' : 'הודעה על ההעברה'}
          hint="הטיוטה מוכנה. השליחה נשארת אצלך.">
          <WhatsAppDraftRow draft={draftFollowUp.draft} phone={phoneFor(draftFollowUp.studentId)} />
        </Section>
      ) : null}

      <View style={styles.list}>
        {pending.length > 0 ? <ListTitle>{`ממתינות לאישור (${pending.length})`}</ListTitle> : null}
        {pending.map((b, i) => (
          <ListItem key={b.id}>
            <Enter index={i}>
              <BookingCard booking={b} movedTo={movedTo(b)} showTutor={false}>
                {actions(b, false)}
              </BookingCard>
            </Enter>
          </ListItem>
        ))}
      </View>

      <View style={styles.toolbar}>
        <Segmented
          label="תצוגה"
          size="compact"
          options={[
            { value: 'week', label: 'שבוע' },
            { value: 'day', label: 'יום' },
            { value: 'history', label: 'היסטוריה' },
          ]}
          value={view}
          onChange={setView}
        />
        {view === 'history' ? null : (
          <View style={styles.pager}>
            <PagerButton label="הקודם" onPress={() => setChosenDay(addDays(selectedDay, -step))} />
            <PagerButton label="היום" onPress={() => setChosenDay(today)} />
            <PagerButton label="הבא" onPress={() => setChosenDay(addDays(selectedDay, step))} />
          </View>
        )}
      </View>

      {view === 'history' ? (
        <View style={styles.list}>
          <ListTitle>היסטוריה</ListTitle>
          {history.length === 0 ? <EmptyState title="אין עדיין שיעורים קודמים." /> : null}
          {history.map((b, i) => (
            <Enter key={b.id} index={i}>
              <BookingCard booking={b} movedTo={movedTo(b)} showTutor={false}>
                {lessonExtras(b)}
                <ContentActions
                  report={b.note.trim() ? { targetType: 'booking', targetId: b.id } : null}
                  block={{ kind: 'booking', bookingId: b.id }}
                  returnTo="/dashboard"
                />
              </BookingCard>
            </Enter>
          ))}
        </View>
      ) : view === 'week' ? (
        <WeekCalendar
          weekStart={weekStart}
          today={today}
          bookings={bookings}
          occurrences={weekOccurrences}
          onSelectDay={(day) => {
            setChosenDay(day);
            setView('day');
          }}
        />
      ) : null}
      {/* After the first visit the day list stays mounted and is only hidden,
          so switching to week or history does not exit every row. */}
      {daySeen ? (
      <View
        style={[styles.list, view !== 'day' && styles.hiddenList]}
        aria-hidden={view !== 'day'}
        accessibilityElementsHidden={view !== 'day'}
        importantForAccessibility={view === 'day' ? 'auto' : 'no-hide-descendants'}
        pointerEvents={view === 'day' ? 'auto' : 'none'}>
          <ListTitle>{formatDayLabel(selectedDay)}</ListTitle>
          {dayItems.length === 0 ? <EmptyState title="אין שיעורים ביום הזה." /> : null}
          {dayItems.map((item, i) => (
            <ListItem key={item.key}>
            <Enter index={i}>
              {item.kind === 'booking' ? (
                <BookingCard booking={item.booking} movedTo={movedTo(item.booking)} showTutor={false}>
                  {actions(item.booking)}
                  {lessonExtras(item.booking)}
                </BookingCard>
              ) : (
                <OccurrenceCard
                  occurrence={item.occurrence}
                  studentName={studentName(item.occurrence)}
                  lessonTypeName={lessonTypeName(item.occurrence)}
                  onOpenStudent={() =>
                    router.push({ pathname: '/tutor-student', params: { id: item.occurrence.studentId } })
                  }>
                  {occurrenceMark(item.occurrence)}
                  {lessonActions(item.occurrence)}
                  {draftFollowUp?.key === item.key ? null : (
                    <LessonDraft draft={actionDraftFor(item.occurrence)} phone={phoneFor(item.occurrence.studentId)} />
                  )}
                </OccurrenceCard>
              )}
            </Enter>
            </ListItem>
          ))}
      </View>
      ) : null}
      {moving ? (
        <MoveLessonSheet
          key={moving.session}
          open={moving.open}
          onClose={() => setMoving((m) => (m ? { ...m, open: false } : null))}
          booking={moving.booking}
          tutor={tutor}
          calendar={calendar}
          onMoved={(result, startsAt) => onMoved(moving.booking, result, startsAt)}
        />
      ) : null}
      {moveLesson ? (
        <MoveOccurrenceSheet
          key={moveLesson.session}
          open={moveLesson.open}
          onClose={() => setMoveLesson((m) => (m ? { ...m, open: false } : null))}
          occurrence={moveLesson.occurrence}
          studentName={studentName(moveLesson.occurrence)}
          busyAround={busyAround(moveLesson.occurrence)}
          bufferMin={tutor.buffer_min}
          rules={calendar.rules}
          today={today}
          now={clock}
          onMoved={(message, slot) => {
            const o = moveLesson.occurrence;
            setDraftFollowUp({
              key: occurrenceKey(o),
              studentId: o.studentId,
              draft: {
                kind: 'reschedule',
                studentName: studentName(o),
                start: slot.start,
                end: slot.end,
                previousStart: o.start,
                previousEnd: o.end,
              },
            });
            setSuccessBanner(message);
            void silentReload();
          }}
        />
      ) : null}
      {noteLesson ? (
        <LessonNoteSheet
          key={noteLesson.session}
          open={noteLesson.open}
          onClose={() => setNoteLesson((m) => (m ? { ...m, open: false } : null))}
          lessonLabel={`${studentName(noteLesson.occurrence)} · ${formatDayLabel(jerusalemDay(new Date(noteLesson.occurrence.start)))} · ${formatTimeRange(noteLesson.occurrence.start, noteLesson.occurrence.end)}`}
          note={noteLesson.occurrence.note}
          onSave={async (note) => {
            await saveLessonNote(userId, noteLesson.occurrence.seriesId, noteLesson.occurrence.day, note);
            setSuccessBanner('ההערה נשמרה');
            void silentReload();
          }}
        />
      ) : null}
      {cancel ? (
        <ConfirmCancelSheet
          key={cancel.session}
          open={cancel.open}
          onClose={() => setCancel((c) => (c ? { ...c, open: false } : null))}
          booking={cancel.booking}
          partyName={bookingStudentName(cancel.booking.student_name)}
          onCancelled={() => onCancelled(cancel.booking.id)}
        />
      ) : null}
    </Shell>
  );
}

function LessonDraft({ draft, phone }: { draft: WhatsAppDraftInput | null; phone: string | null }) {
  if (!draft) return null;
  return <WhatsAppDraftButton draft={draft} phone={phone} />;
}

function ShareProfile({ url, hint }: { url: string; hint: string }) {
  const [result, setResult] = useState<ShareResult>(null);
  const canShare = Platform.OS !== 'web' || typeof navigator.share === 'function';

  async function copy() {
    setResult(null);
    setResult((await copyText(url)) ? 'copied' : 'failed');
  }
  async function share() {
    setResult(null);
    setResult(await shareLink('הפרופיל שלי ב־Leenk', url));
  }

  return (
    <Section title="הקישור לפרופיל שלי" hint={hint}>
      <View style={styles.shareRow}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`העתקת קישור ${url}`}
          onPress={copy}
          style={styles.shareCopy}>
          <Text style={styles.shareCopyLabel}>העתקת קישור</Text>
        </PressableScale>
        {canShare ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`שיתוף ${url}`}
            onPress={share}
            style={styles.sharePrimary}>
            <Text style={styles.sharePrimaryLabel}>שיתוף</Text>
          </PressableScale>
        ) : null}
      </View>
      {result === 'copied' ? (
        <Text role="status" accessibilityLiveRegion="polite" style={styles.shareOk}>
          הקישור הועתק
        </Text>
      ) : null}
      {result === 'shared' ? (
        <Text role="status" accessibilityLiveRegion="polite" style={styles.shareOk}>
          הקישור שותף
        </Text>
      ) : null}
      {result === 'failed' ? (
        <Text role="alert" accessibilityLiveRegion="polite" style={ui.error}>
          ההעתקה נכשלה. נסו שוב.
        </Text>
      ) : null}
    </Section>
  );
}

function PagerButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} hitSlop={slop(3)} style={styles.pagerButton}>
      <Text style={styles.pagerLabel}>{label}</Text>
      <TouchSlop v={3} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  hiddenList: { display: 'none' },
  listTitle: { ...type.heading, color: colors.text },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  pager: {
    flexDirection: 'row',
    padding: 3,
    gap: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pagerButton: {
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagerLabel: { ...type.label, color: colors.primary },
  skeletonLink: { height: 64, borderRadius: radius.xl },
  skeletonWeek: { height: 360, borderRadius: radius.xl },
  shareRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  shareCopy: {
    minHeight: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareCopyLabel: { ...type.label, fontWeight: fonts.bold, color: colors.text },
  sharePrimary: {
    minHeight: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sharePrimaryLabel: { ...type.label, fontWeight: fonts.bold, color: colors.onPrimary },
  shareOk: { ...type.small, color: colors.success },
});
