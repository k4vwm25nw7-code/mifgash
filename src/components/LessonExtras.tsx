import * as Linking from 'expo-linking';
import { createElement } from 'react';
import { Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';

import type { Booking } from '@/lib/api';
import { googleCalendarUrl, lessonEvent } from '@/lib/calendar';
import {
  addDays,
  jerusalemDay,
  lessonMarkChoices,
  paidLabel,
  tutorShareUrl,
  type BookingStatus,
  type LessonMark,
  type PaidVia,
} from '@/lib/domain';
import { formatDayLabel, formatTimeRange } from '@/lib/format';
import { publicBase, usePublicOrigin } from '@/lib/publicUrl';
import { Chip } from './Chip';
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
}: {
  value: LessonMark | null;
  onChange: (next: LessonMark | null) => void;
  busy: boolean;
  ended?: boolean;
}) {
  const options = lessonMarkChoices(ended);
  return (
    <View role="group" aria-label={ended ? 'סימון השיעור' : 'סטטוס תשלום'} style={styles.payment}>
      <Text style={ui.muted}>{ended ? 'סימון' : 'תשלום'}</Text>
      <View style={[ui.row, busy && styles.busy]}>
        {options.map((option) => (
          <Chip
            key={option.value ?? 'none'}
            label={option.label}
            selected={value === option.value}
            onPress={() => !busy && value !== option.value && onChange(option.value)}
          />
        ))}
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

export function MonthStats({ students, lessons }: { students: number; lessons: number }) {
  return (
    <View style={styles.stats} role="group" aria-label="החודש">
      <Stat value={lessons} label="שיעורים החודש" />
      <Stat value={students} label="תלמידים החודש" />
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
  stats: { flexDirection: 'row', gap: space.md },
  stat: {
    flex: 1,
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
});
