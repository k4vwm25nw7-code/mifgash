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
import { formatIls, formatTimeOfDay, type LessonMark } from '@/lib/domain';
import { formatDayLabel, formatTimeRange } from '@/lib/format';
import {
  weeklySummary,
  weeklySummaryHint,
  weekTotals,
  type SummaryDay,
  type SummaryInput,
  type SummaryLesson,
  type WeekTotals,
} from '@/lib/weeklySummary';

const TITLE = 'הסיכום השבועי';

function Shell({ subtitle, children }: { subtitle?: string; children: ReactNode }) {
  return (
    <ScreenShell title={TITLE} subtitle={subtitle ?? 'השבוע שעבר, ו־7 הימים הקרובים עם השיעורים והשעות הפנויות'} back={backTo('/dashboard')}>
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

type Loaded = Omit<SummaryInput, 'now' | 'bookings'> & {
  bookings: Awaited<ReturnType<typeof listBookings>>;
  prices: Map<string, number>;
  bookingMarks: Map<string, LessonMark>;
  lessonMarks: Map<string, LessonMark>;
};

async function fetchInput(tutorId: string): Promise<Loaded> {
  const [bookings, bookingMarks, calendar, students, series, entries] = await Promise.all([
    listBookings({ tutorId }),
    listBookingMarks(tutorId),
    getCalendar(tutorId),
    listTutorStudents(tutorId),
    listLessonSeries({ tutorId }),
    listLessonEntries({ tutorId }),
  ]);
  const lessonMarks = await listLessonMarks(series.map((s) => s.id));
  return {
    bookings,
    rules: calendar.rules,
    timeOff: calendar.timeOff,
    students,
    series,
    entries,
    prices: new Map(calendar.lessonTypes.map((t) => [t.id, t.price_ils])),
    bookingMarks: new Map(bookingMarks.map((m) => [m.booking_id, m.mark])),
    lessonMarks: new Map(lessonMarks.map((m) => [`${m.series_id}|${m.occurrence_day}`, m.mark])),
  };
}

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
  const totals = weekTotals({ ...input, now });
  return (
    <Shell subtitle={weeklySummaryHint(summary)}>
      <TotalsCards totals={totals} requests={summary.requestCount} />
      {summary.days.map((day, i) => (
        <DayCard key={day.day} day={day} today={i === 0} />
      ))}
      <Section title="הסיכום בכל יום ראשון" hint="אפשר לקבל אותו בוואטסאפ או במייל ביום ראשון בבוקר. ההגדרה בפרופיל, והיא כבויה עד שמפעילים אותה.">
        <Button title="להגדרה בפרופיל" variant="secondary" onPress={() => router.push('/profile')} />
      </Section>
    </Shell>
  );
}

function lessonsText(n: number): string {
  return n === 0 ? 'אין' : n === 1 ? 'שיעור אחד' : `${n} שיעורים`;
}

function ils(n: number): string {
  return `\u2066${formatIls(n)}\u2069`;
}

function unpricedText(n: number): string {
  return n === 1 ? 'שיעור אחד' : `${n} שיעורים`;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Text style={styles.line}>
      {label}: <Text style={styles.value}>{value}</Text>
    </Text>
  );
}

function TotalsCards({ totals, requests }: { totals: WeekTotals; requests: number }) {
  const { past, upcoming } = totals;
  return (
    <>
      <Section title="השבוע שעבר" hint={`${formatDayLabel(past.from)} עד ${formatDayLabel(past.to)}`}>
        <View style={styles.lines}>
          <Fact label="שיעורים שהתקיימו" value={lessonsText(past.lessons)} />
          <Fact label="הכנסה" value={ils(past.incomeIls)} />
          {past.cancellations > 0 ? <Fact label="ביטולים" value={String(past.cancellations)} /> : null}
          {past.unpriced > 0 ? <Fact label="בלי מחיר" value={unpricedText(past.unpriced)} /> : null}
        </View>
      </Section>
      <Section title="השבוע הקרוב" hint={`${formatDayLabel(upcoming.from)} עד ${formatDayLabel(upcoming.to)}`}>
        <View style={styles.lines}>
          <Fact label="שיעורים מתוכננים" value={lessonsText(upcoming.lessons)} />
          <Fact label="הכנסה צפויה" value={ils(upcoming.expectedIls)} />
          {requests > 0 ? <Fact label="בקשות שמחכות לאישור" value={String(requests)} /> : null}
          {upcoming.unpriced > 0 ? <Fact label="בלי מחיר" value={unpricedText(upcoming.unpriced)} /> : null}
        </View>
      </Section>
    </>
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
  value: { fontWeight: fonts.bold },
  muted: { ...type.body, color: colors.muted },
  open: { ...type.small, fontWeight: fonts.medium, color: colors.muted },
});
