import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { Booking } from '@/lib/api';
import {
  ANONYMOUS_STUDENT_LABEL,
  PENDING_NAME_LABEL,
  bookingStudentName,
  DELETED_TUTOR_LABEL,
  showDeletedTutorLabel,
  jerusalemDay,
  weekdayOf,
  WEEKDAYS,
  type BookingStatus,
} from '@/lib/domain';
import { formatDayLabel, formatMonthShort, formatTimeRange } from '@/lib/format';
import { movedToLabel } from '@/lib/movedTo';

import { PaidLabel } from './LessonExtras';
import { Avatar } from './Avatar';
import { Skeleton, useShimmer } from './Skeleton';
import { colors, fonts, radius, shadow, space, type } from './theme';
import { useEnter } from './useEnter';

export const STATUS_LABEL: Record<BookingStatus, string> = {
  pending: 'ממתין לאישור',
  confirmed: 'מאושר',
  declined: 'נדחה',
  cancelled: 'בוטל',
};

export const STATUS_COLOR: Record<BookingStatus, string> = {
  pending: colors.warning,
  confirmed: colors.success,
  declined: colors.danger,
  cancelled: colors.muted,
};

const CANCEL_REASON_LABEL: Record<NonNullable<Booking['cancel_reason']>, string> = {
  student_account_deleted: 'בוטל: החשבון שהזמין את השיעור נמחק',
  student_cancelled: 'בוטל בבקשה מצד מי שהזמין',
  tutor_cancelled: 'בוטל על ידי בעל המקצוע',
  tutor_account_deleted: 'בוטל: חשבון בעל המקצוע נמחק',
  auto_declined: 'נסגרה אוטומטית - לא נענתה בזמן',
  rescheduled: movedToLabel(undefined),
};

function reasonLabel(reason: NonNullable<Booking['cancel_reason']>, movedTo: Booking | undefined): string {
  if (reason !== 'rescheduled' || !movedTo) return CANCEL_REASON_LABEL[reason];
  return movedToLabel({
    day: formatDayLabel(jerusalemDay(new Date(movedTo.starts_at))),
    timeRange: formatTimeRange(movedTo.starts_at, movedTo.ends_at),
  });
}

const STATUS_TINT: Record<BookingStatus, string> = {
  pending: colors.warningTint,
  confirmed: colors.successTint,
  declined: colors.dangerTint,
  cancelled: colors.surface,
};

const DATE_BLOCK = 64;

// Weekday, day of month and month, all in Israel time.
function DateBlock({ startsAt, dim }: { startsAt: string; dim: boolean }) {
  const day = jerusalemDay(new Date(startsAt));
  return (
    <View style={[styles.date, dim && styles.dateDim]}>
      <Text style={[styles.dateWeekday, dim && styles.dimText]}>{WEEKDAYS[weekdayOf(day)]}</Text>
      <Text style={[styles.dateDay, dim && styles.dimText]}>{Number(day.slice(8))}</Text>
      <Text style={[styles.dateMonth, dim && styles.dimText]}>{formatMonthShort(startsAt)}</Text>
    </View>
  );
}

function StatusChip({ status }: { status: BookingStatus }) {
  return (
    <View style={[styles.status, { backgroundColor: STATUS_TINT[status] }]}>
      <View style={[styles.statusDot, { backgroundColor: STATUS_COLOR[status] }]} />
      <Text style={[styles.statusLabel, { color: STATUS_COLOR[status] }]}>{STATUS_LABEL[status]}</Text>
    </View>
  );
}

function Chevron({ open }: { open: boolean }) {
  return <View style={[styles.chevron, { transform: [{ rotate: open ? '-135deg' : '45deg' }] }]} />;
}

// The expanded actions fade and rise in.
function Details({ children }: { children: ReactNode }) {
  const entering = useEnter();
  return <Animated.View style={[styles.details, entering]}>{children}</Animated.View>;
}

type Props = {
  booking: Booking;
  // The booking this one was moved to, when it is loaded.
  movedTo?: Booking;
  showTutor?: boolean;
  // A short call to action on the collapsed card, e.g. "אפשר לדרג".
  hint?: string;
  // With onToggle the card collapses: children show only while expanded.
  expanded?: boolean;
  onToggle?: () => void;
  // Shown whenever the card is rendered (collapsed or expanded), outside Details.
  persistent?: ReactNode;
  children?: ReactNode;
};

// One lesson: a big date, the time, lesson type, status and the tutor (for
// students) or whom the lesson is with and who booked it (for the tutor).
// Actions go in children.
export function BookingCard({ booking, movedTo, showTutor = true, hint, expanded = false, onToggle, persistent, children }: Props) {
  const inactive = booking.status === 'cancelled' || booking.status === 'declined';
  const tutor = showTutor ? booking.tutors : null;
  const deletedTutor = showTutor && showDeletedTutorLabel(booking.tutor_id);
  const studentName = bookingStudentName(booking.student_name);
  const unnamed = !showTutor && booking.status === 'pending' ? PENDING_NAME_LABEL : ANONYMOUS_STUDENT_LABEL;
  const summary = (
    <>
      <View style={styles.top}>
        <DateBlock startsAt={booking.starts_at} dim={inactive} />
        <View style={styles.main}>
          <Text style={[styles.time, inactive && styles.timeInactive]}>
            {formatTimeRange(booking.starts_at, booking.ends_at)}
          </Text>
          {booking.lesson_types ? (
            <Text style={styles.lessonType} numberOfLines={1}>
              {booking.lesson_types.name}
            </Text>
          ) : null}
          {!showTutor ? (
            <Text style={styles.student} numberOfLines={1}>
              {studentName ? `שיעור עם ${studentName}` : unnamed}
              {booking.booked_by_name ? ` · דרך ${booking.booked_by_name}` : ''}
            </Text>
          ) : null}
          <View style={styles.meta}>
            <StatusChip status={booking.status} />
            <PaidLabel status={booking.status} paidVia={booking.paid_via} />
          </View>
          {booking.cancel_reason ? (
            <Text style={styles.reason}>{reasonLabel(booking.cancel_reason, movedTo)}</Text>
          ) : null}
          {booking.status === 'declined' && booking.decline_reason ? (
            <Text style={styles.reason}>סיבת הדחייה: {booking.decline_reason}</Text>
          ) : null}
        </View>
        {onToggle ? <Chevron open={expanded} /> : null}
      </View>
      {booking.note ? (
        <Text style={styles.note} numberOfLines={onToggle && !expanded ? 1 : undefined}>
          {booking.note}
        </Text>
      ) : null}
      {tutor || deletedTutor || hint ? (
        <View style={styles.footer}>
          {tutor ? (
            <View style={styles.tutor}>
              <Avatar name={tutor.display_name} uri={tutor.photo_url} seed={booking.tutor_id ?? booking.id} size={28} />
              <Text style={styles.tutorName} numberOfLines={1}>
                {tutor.display_name}
              </Text>
            </View>
          ) : deletedTutor ? (
            <Text style={styles.tutorName} numberOfLines={1}>
              {DELETED_TUTOR_LABEL}
            </Text>
          ) : (
            <View />
          )}
          {hint && !expanded ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
      ) : null}
    </>
  );
  return (
    <View style={styles.card}>
      {onToggle ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityHint={expanded ? 'סגירת הפרטים' : 'פתיחת הפרטים והפעולות'}
          onPress={onToggle}
          style={({ pressed }) => [styles.summary, pressed && styles.summaryPressed]}>
          {summary}
        </Pressable>
      ) : (
        <View style={styles.summary}>{summary}</View>
      )}
      {persistent ? <View style={styles.persistent}>{persistent}</View> : null}
      {children && (expanded || !onToggle) ? <Details>{children}</Details> : null}
    </View>
  );
}

// Same footprint as a collapsed BookingCard.
export function BookingCardSkeleton() {
  const shimmer = useShimmer();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.card, styles.skeletonCard]}>
      <View style={[styles.summary, styles.top]}>
        <Skeleton shimmer={shimmer} style={styles.skeletonDate} />
        <View style={styles.main}>
          <Skeleton shimmer={shimmer} style={styles.skeletonTime} />
          <Skeleton shimmer={shimmer} style={styles.skeletonLine} />
          <Skeleton shimmer={shimmer} style={styles.skeletonChip} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    boxShadow: shadow.lifted,
    overflow: 'hidden',
  },
  summary: { padding: space.lg, gap: space.md },
  summaryPressed: { backgroundColor: colors.surface },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  date: {
    width: DATE_BLOCK,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
  },
  dateDim: { backgroundColor: colors.surface },
  dateWeekday: { ...type.caption, fontWeight: fonts.medium, color: colors.primary },
  dateDay: { ...type.title, lineHeight: 30, color: colors.primary, fontVariant: ['tabular-nums'] },
  dateMonth: { ...type.caption, color: colors.primary },
  dimText: { color: colors.muted },
  main: { flex: 1, gap: space.xs, alignItems: 'flex-start' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, marginTop: 2 },
  time: { ...type.heading, fontSize: 20, lineHeight: 26, color: colors.text, fontVariant: ['tabular-nums'] },
  timeInactive: { color: colors.muted, textDecorationLine: 'line-through' },
  lessonType: { ...type.small, color: colors.muted, alignSelf: 'stretch' },
  student: { ...type.small, fontWeight: fonts.medium, color: colors.text, alignSelf: 'stretch' },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 24,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    marginTop: 2,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusLabel: { ...type.caption, fontSize: 13, lineHeight: 18, fontWeight: fonts.medium },
  chevron: {
    width: 9,
    height: 9,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderColor: colors.muted,
    marginHorizontal: space.xs,
  },
  reason: { ...type.small, color: colors.muted, alignSelf: 'stretch' },
  note: { ...type.small, color: colors.muted },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  tutor: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 },
  tutorName: { ...type.label, color: colors.text, flexShrink: 1 },
  hint: { ...type.caption, fontSize: 13, fontWeight: fonts.medium, color: colors.primary },
  persistent: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.lg,
    gap: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  details: {
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
    paddingTop: space.md,
    gap: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  skeletonCard: { boxShadow: 'none' },
  skeletonDate: { width: DATE_BLOCK, height: 76, borderRadius: radius.lg },
  skeletonTime: { width: 120, height: 20 },
  skeletonLine: { width: '60%', height: 12 },
  skeletonChip: { width: 72, height: 22, borderRadius: radius.pill },
});
