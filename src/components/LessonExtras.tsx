import * as Linking from 'expo-linking';
import { createElement } from 'react';
import { Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';

import type { Booking } from '@/lib/api';
import { googleCalendarUrl, lessonEvent } from '@/lib/calendar';
import {
  addDays,
  formatIls,
  formatMonthTitle,
  jerusalemDay,
  lessonMarkChoices,
  openLessonsNote,
  paidLabel,
  punchHint,
  punchLine,
  tutorShareUrl,
  type BookingStatus,
  type LessonMark,
  type LowPunch,
  type PaidVia,
  type TutorMonthStats,
  type UnmarkedMonthLesson,
} from '@/lib/domain';
import { formatDayLabel, formatTimeRange } from '@/lib/format';
import { publicBase, usePublicOrigin } from '@/lib/publicUrl';
import { Chip, ChoiceRow } from './Chip';
import { PressableScale } from './PressableScale';
import { colors, fonts, radius, space, type, ui } from './theme';

type Viewer = 'student' | 'tutor';

// Opens a link in a new tab on web and in the browser on native.
function ExternalLink({ href, style, children }: { href: string; style: TextStyle; children: string }) {
  if (Platform.OS !== 'web') {
    return (
      <PressableScale accessibilityRole="button" onPress={() => void Linking.openURL(href).catch(() => undefined)}>
        <Text style={style}>{children}</Text>
      </PressableScale>
    );
  }
  // A raw <a> reads a numeric lineHeight as a multiplier, not pixels.
  const flat = StyleSheet.flatten(style) ?? {};
  const lineHeight = typeof flat.lineHeight === 'number' ? `${flat.lineHeight}px` : flat.lineHeight;
  return createElement(
    'a',
    { href, role: 'link', target: '_blank', rel: 'noopener noreferrer', style: { ...flat, lineHeight } },
    children,
  );
}

// "היום" / "מחר" / "יום שני 14/12" for an instant, relative to now (Israel time).
function relativeDay(instant: string, now: Date): string {
  const day = jerusalemDay(new Date(instant));
  const today = jerusalemDay(now);
  if (day === today) return 'היום';
  if (day === addDays(today, 1)) return 'מחר';
  return formatDayLabel(day);
}

// In-app reminder for a confirmed lesson that starts within 24 hours.
export function LessonReminder({
  booking,
  viewer,
  now,
  onPress,
}: {
  booking: Booking;
  viewer: Viewer;
  now: Date;
  onPress?: () => void;
}) {
  const started = Date.parse(booking.starts_at) <= now.getTime();
  const who = viewer === 'student' && booking.tutors ? ` עם ${booking.tutors.display_name}` : '';
  const what = booking.lesson_types ? ` · ${booking.lesson_types.name}` : '';
  const when = started ? 'השיעור מתקיים עכשיו' : `שיעור ${relativeDay(booking.starts_at, now)}`;
  const time = formatTimeRange(booking.starts_at, booking.ends_at);
  const detail = `${who}${what}`.replace(/^ · | /, '') || 'שיעור מאושר';
  return (
    <PressableScale
      accessibilityRole={onPress ? 'button' : undefined}
      aria-label={`תזכורת: ${when}, ${time}, ${detail}`}
      onPress={onPress}
      disabled={!onPress}
      style={styles.reminder}>
      <Text style={styles.reminderBell} aria-hidden>
        🔔
      </Text>
      <View style={styles.reminderText}>
        <Text style={styles.reminderLabel}>תזכורת</Text>
        <Text style={styles.reminderWhen}>
          {when} · {time}
        </Text>
        <Text style={styles.reminderLabel}>{detail}</Text>
      </View>
    </PressableScale>
  );
}

// The payment line on a lesson card, for both sides.
export function PaidLabel({ status, paidVia }: { status: BookingStatus; paidVia: PaidVia | null }) {
  const label = paidLabel(status, paidVia);
  if (!label) return null;
  return <Text style={styles.paid}>{label}</Text>;
}

// The tutor marks a confirmed lesson. Until it ends, the chips are unpaid, Bit
// and PayBox. Afterwards they can also record cash or a no-show. Unmarked is
// the default; nothing here is required, and the money moves outside the app.
export function PaymentToggle({
  value,
  onChange,
  busy,
  ended = false,
  label,
}: {
  value: LessonMark | null;
  onChange: (next: LessonMark | null) => void;
  busy: boolean;
  ended?: boolean;
  // Set when more than one toggle is on the page, so each group has its own name.
  label?: string;
}) {
  const options = lessonMarkChoices(ended);
  return (
    <View style={styles.payment}>
      <Text style={ui.muted}>{ended ? 'סימון' : 'תשלום'}</Text>
      <View style={busy ? styles.busy : undefined}>
        <ChoiceRow label={label ?? (ended ? 'סימון השיעור' : 'סטטוס תשלום')}>
          {options.map((option) => (
            <Chip
              kind="radio"
              key={option.value ?? 'none'}
              label={option.label}
              selected={value === option.value}
              onPress={() => !busy && value !== option.value && onChange(option.value)}
            />
          ))}
        </ChoiceRow>
      </View>
    </View>
  );
}

// A Google Calendar link for a confirmed lesson. Rendered only after the
// client has loaded the booking, so window is available.
export function AddToCalendar({ booking, viewer }: { booking: Booking; viewer: Viewer }) {
  const origin = usePublicOrigin();
  if (!origin) return null;
  const event = lessonEvent({
    starts_at: booking.starts_at,
    ends_at: booking.ends_at,
    note: booking.note,
    lessonType: booking.lesson_types?.name ?? null,
    viewer,
    tutor: booking.tutors,
    link:
      viewer === 'student' && booking.tutor_id
        ? tutorShareUrl(origin, publicBase(), booking.tutor_id)
        : `${origin}${publicBase()}/dashboard`,
  });
  return (
    <View style={styles.calendar}>
      <Text style={ui.muted}>הוספה ליומן</Text>
      <ExternalLink href={googleCalendarUrl(event)} style={styles.calendarLink}>
        Google Calendar
      </ExternalLink>
    </View>
  );
}

// One Israel month: app bookings and regular lessons, shekels, and what is still unmarked.
export function MonthStats({
  month,
  stats,
  onPrevious,
  onNext,
  canNext,
  busyKey,
  onMark,
  lowPunches = [],
  onOpenStudent,
}: {
  month: string;
  stats: TutorMonthStats;
  onPrevious: () => void;
  onNext: () => void;
  canNext: boolean;
  busyKey: string | null;
  onMark: (lesson: UnmarkedMonthLesson, mark: LessonMark | null) => void;
  lowPunches?: readonly LowPunch[];
  onOpenStudent?: (studentId: string) => void;
}) {
  const openNote = openLessonsNote(stats.openLessons);
  return (
    <View style={styles.month} role="group" aria-label="סיכום החודש">
      <Text style={styles.monthTitle}>{formatMonthTitle(month)}</Text>
      <View style={styles.monthNav}>
        <MonthStep label="חודש שלפני" onPress={onPrevious} />
        <MonthStep label="חודש שאחרי" onPress={onNext} disabled={!canNext} />
      </View>
      <View style={styles.stats}>
        <Stat value={stats.lessons} label="שיעורים" />
        <Stat value={stats.students} label="תלמידים" />
        <Stat value={stats.noShows} label="אי-הגעות" />
        <Stat value={stats.cancellations} label="ביטולים" />
      </View>
      <View style={styles.money}>
        <MoneyLine label="מחיר השיעורים" value={`\u2066${formatIls(stats.expectedIls)}\u2069`} />
        <MoneyLine label="סומן כשולם" value={`\u2066${formatIls(stats.paidIls)}\u2069`} />
        {stats.unpriced > 0 ? (
          <MoneyLine label="בלי מחיר" value={stats.unpriced === 1 ? 'שיעור אחד' : `${stats.unpriced} שיעורים`} />
        ) : null}
        {openNote ? <Text style={styles.openNote}>{openNote}</Text> : null}
      </View>
      {lowPunches.length > 0 ? (
        <View style={styles.unmarkedBlock}>
          <Text style={styles.unmarkedTitle}>כרטיסיות שנגמרות</Text>
          {lowPunches.map((card) => {
            const line = punchLine(card.remaining, card.size);
            const hint = punchHint(card.remaining);
            return (
              <PressableScale
                key={card.studentId}
                accessibilityRole="button"
                accessibilityLabel={`${card.name}, ${line}`}
                onPress={() => onOpenStudent?.(card.studentId)}
                style={styles.unmarkedRow}>
                <Text style={styles.unmarkedName}>{card.name}</Text>
                <Text style={styles.openNote}>{line}</Text>
                {hint ? <Text style={styles.punchHint}>{hint}</Text> : null}
              </PressableScale>
            );
          })}
        </View>
      ) : null}
      <View style={styles.unmarkedBlock}>
        <Text style={styles.unmarkedTitle}>עדיין לא סומן</Text>
        {stats.unmarked.length === 0 ? <Text style={ui.muted}>אין שיעורים שצריך לסמן</Text> : null}
        {stats.unmarked.map((item) => (
          <View key={item.key} style={styles.unmarkedRow}>
            <Text style={styles.unmarkedName}>{item.studentName}</Text>
            <Text style={ui.muted}>
              {`${formatDayLabel(jerusalemDay(new Date(item.startsAt)))} · ${formatTimeRange(item.startsAt, item.endsAt)}`}
            </Text>
            <Text style={ui.muted}>{item.priceIls === null ? 'בלי מחיר' : `\u2066${formatIls(item.priceIls)}\u2069`}</Text>
            <PaymentToggle
              label={`סימון ${item.studentName}, ${formatDayLabel(jerusalemDay(new Date(item.startsAt)))}, ${formatTimeRange(item.startsAt, item.endsAt)}`}
              value={null}
              ended
              busy={busyKey === item.key}
              onChange={(mark) => onMark(item, mark)}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

function MonthStep({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.monthStep, disabled && styles.monthStepDisabled]}>
      <Text style={styles.monthStepLabel}>{label}</Text>
    </PressableScale>
  );
}

function MoneyLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.moneyLine}>
      <Text style={styles.moneyLabel}>{label}</Text>
      <Text style={styles.moneyValue}>{value}</Text>
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  reminder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.infoTint,
  },
  reminderBell: { ...type.heading },
  reminderText: { flex: 1, gap: 2, alignItems: 'flex-start' },
  reminderLabel: { ...type.small, color: colors.info, alignSelf: 'stretch' },
  reminderWhen: { ...type.label, fontWeight: fonts.bold, color: colors.text, alignSelf: 'stretch' },
  paid: { ...type.caption, fontSize: 13, lineHeight: 18, fontWeight: fonts.medium, color: colors.success },
  payment: { gap: space.xs, alignItems: 'flex-start' },
  busy: { opacity: 0.6 },
  calendar: { gap: space.xs, alignItems: 'flex-start' },
  calendarLink: {
    ...type.label,
    fontWeight: fonts.bold,
    color: colors.primary,
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    overflow: 'hidden',
  },
  month: { gap: space.md },
  monthTitle: { ...type.heading, color: colors.text, textAlign: 'center' },
  monthNav: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  monthStep: {
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthStepDisabled: { opacity: 0.4 },
  monthStepLabel: { ...type.label, color: colors.primary },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  stat: {
    flexGrow: 1,
    flexBasis: '40%',
    gap: 2,
    padding: space.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'flex-start',
  },
  statValue: { ...type.title, color: colors.primary, fontVariant: ['tabular-nums'] },
  statLabel: { ...type.small, color: colors.muted },
  money: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  moneyLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md },
  moneyLabel: { ...type.label, color: colors.text },
  moneyValue: { ...type.label, fontWeight: fonts.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  openNote: { ...type.small, color: colors.muted },
  punchHint: { ...type.small, color: colors.warning },
  unmarkedBlock: { gap: space.sm },
  unmarkedTitle: { ...type.label, fontWeight: fonts.bold, color: colors.text },
  unmarkedRow: {
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'flex-start',
  },
  unmarkedName: { ...type.label, fontWeight: fonts.bold, color: colors.text },
});
