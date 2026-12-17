import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { backTo, ScreenShell } from '@/components/ScreenShell';
import { Section } from '@/components/Section';
import { SignInPrompt } from '@/components/SignInPrompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { colors, fonts, space, type } from '@/components/theme';
import {
  getCalendar,
  listBookingMarks,
  listBookings,
  listLessonEntries,
  listLessonMarks,
  listLessonSeries,
  listTutorStudents,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatTimeOfDay, type LessonMark } from '@/lib/domain';
import { formatDayLabel, formatTimeRange } from '@/lib/format';
import {
  pastWeekLines,
  upcomingWeekLines,
  weeklyMoney,
  weeklySummary,
  weeklySummaryHint,
  type SummaryDay,
  type SummaryInput,
  type SummaryLesson,
  type WeekSlice,
  type WeeklyMoneyInput,
} from '@/lib/weeklySummary';

const TITLE = 'הסיכום השבועי';

function Shell({ subtitle, children }: { subtitle?: string; children: ReactNode }) {
  return (
    <ScreenShell title={TITLE} subtitle={subtitle ?? 'השבוע שעבר והשבוע הקרוב: שיעורים, הכנסה ושעות פנויות'} back={backTo('/dashboard')}>
      {children}
    </ScreenShell>
  );
}

// Opened from the dashboard and from the Sunday message, so a signed-out
// visitor returns here after signing in.
export default function WeeklySummaryScreen() {
  const { session, loading, role, roleLoading } = useAuth();
  if (loading || (session && roleLoading)) {
    return (
      <Shell>
        <LoadingState label="טוענים את הסיכום השבועי" />
      </Shell>
    );
  }
  if (!session) {
    return (
      <Shell>
        <SignInPrompt message="כדי לראות את הסיכום השבועי יש להתחבר." next="/weekly-summary" />
      </Shell>
    );
  }
  if (role !== 'tutor') {
    return (
      <Shell>
        <EmptyState title="הסיכום השבועי זמין לבעלי מקצוע." />
      </Shell>
    );
  }
  // Keyed by user so switching accounts drops the previous user's data.
  return <Summary key={session.user.id} tutorId={session.user.id} />;
}

async function fetchInput(tutorId: string): Promise<Omit<SummaryInput, 'now'> & Pick<WeeklyMoneyInput, 'bookings' | 'bookingMarks' | 'lessonMarks' | 'prices'>> {
  const [bookings, calendar, students, series, entries, bookingMarkRows] = await Promise.all([
    listBookings({ tutorId }),
    getCalendar(tutorId),
    listTutorStudents(tutorId),
    listLessonSeries({ tutorId }),
    listLessonEntries({ tutorId }),
    listBookingMarks(tutorId),
  ]);
  const lessonMarkRows = await listLessonMarks(series.map((item) => item.id));
  const bookingMarks = new Map(bookingMarkRows.map((row) => [row.booking_id, row.mark]));
  const lessonMarks = new Map<string, LessonMark>(
    lessonMarkRows.map((row) => [`${row.series_id}|${row.occurrence_day}`, row.mark]),
  );
  return {
    bookings,
    rules: calendar.rules,
    timeOff: calendar.timeOff,
    students,
    series,
    entries,
    bookingMarks,
    lessonMarks,
    prices: new Map(calendar.lessonTypes.map((type) => [type.id, type.price_ils])),
  };
}

type Loaded = Omit<SummaryInput, 'now' | 'bookings'> &
  Pick<WeeklyMoneyInput, 'bookings' | 'bookingMarks' | 'lessonMarks' | 'prices'>;

function Summary({ tutorId }: { tutorId: string }) {
  const [input, setInput] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState(false);
  const latest = useRef(0);

  const load = useCallback(() => {
    const request = ++latest.current;
    fetchInput(tutorId).then(
      (loaded) => {
        if (request !== latest.current) return;
        setInput(loaded);
        setLoadError(false);
      },
      () => request === latest.current && setLoadError(true),
    );
  }, [tutorId]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        latest.current++;
      };
    }, [load]),
  );

  if (!input) {
    return (
      <Shell>
        {loadError ? (
          <ErrorState message="לא הצלחנו לטעון את הסיכום השבועי" onRetry={load} />
        ) : (
          <LoadingState label="טוענים את הסיכום השבועי" />
        )}
      </Shell>
    );
  }

  const now = new Date();
  const summary = weeklySummary({ ...input, now });
  const money = weeklyMoney({ ...input, now });
  return (
    <Shell subtitle={weeklySummaryHint(summary, money.past)}>
      <WeekTotals title="השבוע שעבר" slice={money.past} lines={pastWeekLines(money.past)} />
      <WeekTotals title="7 הימים הקרובים" slice={money.upcoming} lines={upcomingWeekLines(money.upcoming, money.pending)} />
      {summary.days.map((day, i) => (
        <DayCard key={day.day} day={day} today={i === 0} />
      ))}
      <Section title="הסיכום בכל יום ראשון" hint="אפשר לקבל אותו בוואטסאפ או במייל ביום ראשון בבוקר. ההגדרה בפרופיל, והיא כבויה עד שמפעילים אותה.">
        <Button title="להגדרה בפרופיל" variant="secondary" onPress={() => router.push('/profile')} />
      </Section>
    </Shell>
  );
}

function WeekTotals({ title, slice, lines }: { title: string; slice: WeekSlice; lines: string[] }) {
  return (
    <Section title={title} hint={`${formatDayLabel(slice.from)} עד ${formatDayLabel(slice.to)}`}>
      <View style={styles.lines}>
        {lines.map((line, index) => (
          <Text key={`${slice.from}-${index}`} style={styles.line}>
            {line}
          </Text>
        ))}
      </View>
    </Section>
  );
}

function lessonLine(l: SummaryLesson, extra?: string): string {
  return [formatTimeRange(l.start, l.end), l.name, l.regular ? 'שיעור קבוע' : '', extra ?? ''].filter(Boolean).join(' · ');
}

function openLine(day: SummaryDay): string {
  if (day.off) return 'יום חופש';
  if (!day.works) return 'אין שעות פעילות ביום הזה';
  if (day.open.length === 0) return 'אין שעות פנויות';
  const ranges = day.open.map((r) => `\u2066${formatTimeOfDay(r.startMin)}–${formatTimeOfDay(r.endMin)}\u2069`);
  return `שעות פנויות: ${ranges.join(', ')}`;
}

function DayCard({ day, today }: { day: SummaryDay; today: boolean }) {
  const label = formatDayLabel(day.day);
  return (
    <Section title={today ? `היום, ${label}` : label}>
      <View style={styles.lines}>
        {day.lessons.length === 0 && day.requests.length === 0 ? <Text style={styles.muted}>אין שיעורים</Text> : null}
        {day.lessons.map((l) => (
          <Text key={l.key} style={styles.line}>
            {lessonLine(l)}
          </Text>
        ))}
        {day.requests.map((l) => (
          <Text key={l.key} style={styles.line}>
            {lessonLine(l, 'מחכה לאישור')}
          </Text>
        ))}
        <Text style={styles.open}>{openLine(day)}</Text>
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  lines: { gap: space.xs, alignItems: 'flex-start' },
  line: { ...type.body, color: colors.text },
  muted: { ...type.body, color: colors.muted },
  open: { ...type.small, fontWeight: fonts.medium, color: colors.muted },
});
