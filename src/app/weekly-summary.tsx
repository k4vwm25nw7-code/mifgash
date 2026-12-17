import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { backTo, ScreenShell } from '@/components/ScreenShell';
import { Section } from '@/components/Section';
import { SignInPrompt } from '@/components/SignInPrompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { colors, fonts, space, type } from '@/components/theme';
import { getCalendar, listBookings, listLessonEntries, listLessonSeries, listTutorStudents } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatTimeOfDay } from '@/lib/domain';
import { formatDayLabel, formatTimeRange } from '@/lib/format';
import { weeklySummary, weeklySummaryHint, type SummaryDay, type SummaryInput, type SummaryLesson } from '@/lib/weeklySummary';

const TITLE = 'הסיכום השבועי';

function Shell({ subtitle, children }: { subtitle?: string; children: ReactNode }) {
  return (
    <ScreenShell title={TITLE} subtitle={subtitle ?? 'השיעורים והשעות הפנויות ב-7 הימים הקרובים'} back={backTo('/dashboard')}>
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

async function fetchInput(tutorId: string): Promise<Omit<SummaryInput, 'now'>> {
  const [bookings, calendar, students, series, entries] = await Promise.all([
    listBookings({ tutorId }),
    getCalendar(tutorId),
    listTutorStudents(tutorId),
    listLessonSeries({ tutorId }),
    listLessonEntries({ tutorId }),
  ]);
  return { bookings, rules: calendar.rules, timeOff: calendar.timeOff, students, series, entries };
}

function Summary({ tutorId }: { tutorId: string }) {
  const [input, setInput] = useState<Omit<SummaryInput, 'now'> | null>(null);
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

  const summary = weeklySummary({ ...input, now: new Date() });
  return (
    <Shell subtitle={weeklySummaryHint(summary)}>
      {summary.days.map((day, i) => (
        <DayCard key={day.day} day={day} today={i === 0} />
      ))}
      <Section title="הסיכום בכל יום ראשון" hint="אפשר לקבל אותו בוואטסאפ או במייל ביום ראשון בבוקר. ההגדרה בפרופיל, והיא כבויה עד שמפעילים אותה.">
        <Button title="להגדרה בפרופיל" variant="secondary" onPress={() => router.push('/profile')} />
      </Section>
    </Shell>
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
