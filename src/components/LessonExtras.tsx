import { File, Paths } from 'expo-file-system';
import * as Linking from 'expo-linking';
import * as Sharing from 'expo-sharing';
import { createElement } from 'react';
import { Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';

import type { Booking } from '@/lib/api';
import { buildIcs, googleCalendarUrl, icsDataUrl, icsFileName, lessonEvent, type CalendarEvent } from '@/lib/calendar';
import {
  addDays,
  jerusalemDay,
  PAID_VIA_LABEL,
  paidLabel,
  tutorShareUrl,
  type BookingStatus,
  type PaidVia,
} from '@/lib/domain';
import { formatDayLabel, formatTimeRange } from '@/lib/format';
import { publicBase, usePublicOrigin } from '@/lib/publicUrl';
import { Chip } from './Chip';
import { PressableScale } from './PressableScale';
import { colors, fonts, radius, space, type, ui } from './theme';

type Viewer = 'student' | 'tutor';

function CalendarLink({
  href,
  download,
  external,
  style,
  children,
  onPress,
}: {
  // Native only: what pressing the button does.
  onPress: () => void;
  href: string;
  download?: string;
  external?: boolean;
  style: TextStyle;
  children: string;
}) {
  if (Platform.OS !== 'web') {
    return (
      <PressableScale accessibilityRole="button" onPress={onPress}>
        <Text style={style}>{children}</Text>
      </PressableScale>
    );
  }
  // A raw <a> reads a numeric lineHeight as a multiplier, not pixels.
  const flat = StyleSheet.flatten(style) ?? {};
  const lineHeight = typeof flat.lineHeight === 'number' ? `${flat.lineHeight}px` : flat.lineHeight;
  const attrs: Record<string, string> = { href, role: 'link' };
  if (download) attrs.download = download;
  if (external) {
    attrs.target = '_blank';
    attrs.rel = 'noopener noreferrer';
  }
  return createElement('a', { ...attrs, style: { ...flat, lineHeight } }, children);
}

// Native: writes the event to a cache file and opens the share sheet, which
// offers the calendar apps.
async function shareIcs(event: CalendarEvent, ics: string) {
  const file = new File(Paths.cache, icsFileName(event));
  await file.write(ics);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/calendar', UTI: 'com.apple.ical.ics' });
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

// The tutor marks a confirmed lesson paid (manually; the money moves in Bit or PayBox).
export function PaymentToggle({
  value,
  onChange,
  busy,
}: {
  value: PaidVia | null;
  onChange: (next: PaidVia | null) => void;
  busy: boolean;
}) {
  const options: [PaidVia | null, string][] = [
    [null, 'לא שולם'],
    ['bit', PAID_VIA_LABEL.bit],
    ['paybox', PAID_VIA_LABEL.paybox],
  ];
  return (
    <View role="group" aria-label="סטטוס תשלום" style={styles.payment}>
      <Text style={ui.muted}>תשלום</Text>
      <View style={[ui.row, busy && styles.busy]}>
        {options.map(([v, label]) => (
          <Chip key={label} label={label} selected={value === v} onPress={() => !busy && value !== v && onChange(v)} />
        ))}
      </View>
    </View>
  );
}

// .ics download and a Google Calendar link for a confirmed lesson. Rendered
// only after the client has loaded the booking, so window is available.
export function AddToCalendar({ booking, viewer }: { booking: Booking; viewer: Viewer }) {
  const origin = usePublicOrigin();
  if (!origin) return null;
  const event = lessonEvent({
    id: booking.id,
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
  const ics = buildIcs(event, new Date());
  return (
    <View style={styles.calendar}>
      <Text style={ui.muted}>הוספה ליומן</Text>
      <View style={ui.row}>
        <CalendarLink
          href={icsDataUrl(ics)}
          download="mifgash-lesson.ics"
          onPress={() => void shareIcs(event, ics).catch(() => undefined)}
          style={styles.calendarLink}>
          הורדת קובץ יומן (.ics)
        </CalendarLink>
        <CalendarLink
          href={googleCalendarUrl(event)}
          external
          onPress={() => void Linking.openURL(googleCalendarUrl(event)).catch(() => undefined)}
          style={styles.calendarLink}>
          Google Calendar
        </CalendarLink>
      </View>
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
