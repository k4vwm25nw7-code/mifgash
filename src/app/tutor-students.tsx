import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Enter } from '@/components/Enter';
import { LinkCard } from '@/components/LinkCard';
import { backTo, ScreenShell } from '@/components/ScreenShell';
import { SectionHeader } from '@/components/Section';
import { SignInPrompt } from '@/components/SignInPrompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { TutorStudentSheet } from '@/components/TutorStudentSheet';
import { colors, space, type } from '@/components/theme';
import { getTutor, listLessonSeries, listTutorStudents } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  activeSeries,
  domainTerms,
  jerusalemDay,
  tutorTerms,
  WEEKDAYS,
  type DomainTerms,
  type LessonSeries,
  type TutorStudent,
} from '@/lib/domain';
import { formatMinutesRange } from '@/lib/format';

type Data = { students: TutorStudent[]; series: LessonSeries[]; terms: DomainTerms };

// The pro's own words (מתאמנים for a coach) once the profile is loaded.
function Shell({ terms = domainTerms(undefined), children }: { terms?: DomainTerms; children: ReactNode }) {
  return (
    <ScreenShell
      title={`ה${terms.clients} שלי`}
      subtitle={`${terms.clients} קבועים מחוץ לאפליקציה`}
      back={backTo('/dashboard')}>
      {children}
    </ScreenShell>
  );
}

// "יום שני · 16:00–17:00", one per running series, or a fallback line.
function seriesSummary(series: readonly LessonSeries[], today: string): string {
  const running = activeSeries(series, today);
  if (running.length === 0) return 'אין שיעור קבוע';
  return running.map((s) => `יום ${WEEKDAYS[s.weekday]} · ${formatMinutesRange(s.start_min, s.minutes)}`).join('  ');
}

export default function TutorStudentsScreen() {
  const { session, loading, role, roleLoading } = useAuth();
  if (loading || (session && roleLoading)) {
    return (
      <Shell>
        <LoadingState label="טוענים את רשימת התלמידים" />
      </Shell>
    );
  }
  if (!session) {
    return (
      <Shell>
        <SignInPrompt message="כדי לראות את רשימת התלמידים יש להתחבר." />
      </Shell>
    );
  }
  if (role !== 'tutor') {
    return (
      <Shell>
        <EmptyState title="רשימת התלמידים זמינה למורים." />
      </Shell>
    );
  }
  // Keyed by user so switching accounts drops the previous user's private data.
  return <StudentList key={session.user.id} tutorId={session.user.id} />;
}

function StudentList({ tutorId }: { tutorId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [sheet, setSheet] = useState<{ open: boolean; session: number } | null>(null);
  const latest = useRef(0);

  const load = useCallback(() => {
    const request = ++latest.current;
    Promise.all([listTutorStudents(tutorId), listLessonSeries({ tutorId }), getTutor(tutorId)]).then(
      ([students, series, tutor]) => {
        if (request !== latest.current) return;
        setData({ students, series, terms: tutorTerms(tutor?.subjects ?? []) });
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

  const openAdd = () => setSheet((s) => ({ open: true, session: (s?.session ?? 0) + 1 }));

  if (!data) {
    return (
      <Shell>
        {loadError ? (
          <ErrorState message="לא הצלחנו לטעון את רשימת התלמידים" onRetry={load} />
        ) : (
          <LoadingState label="טוענים את רשימת התלמידים" />
        )}
      </Shell>
    );
  }

  const today = jerusalemDay(new Date());
  const active = data.students.filter((s) => s.active);
  const former = data.students.filter((s) => !s.active);
  const row = (s: TutorStudent, i: number) => (
    <Enter key={s.id} index={i}>
      <LinkCard
        title={s.name}
        hint={seriesSummary(
          data.series.filter((x) => x.tutor_student_id === s.id),
          today,
        )}
        onPress={() => router.push({ pathname: '/tutor-student', params: { id: s.id } })}
      />
    </Enter>
  );

  const { terms } = data;
  return (
    <Shell terms={terms}>
      {loadError ? <ErrorState message="לא הצלחנו לרענן את הרשימה" onRetry={load} /> : null}
      <Text style={styles.intro}>
        {`ה${terms.sessions} הקבועים מופיעים ביומן, והשעות שלהם לא מוצעות להזמנה באפליקציה. הרשימה גלויה רק לך.`}
      </Text>
      <Button title={`הוספה לרשימת ה${terms.clients}`} onPress={openAdd} />
      {data.students.length === 0 ? (
        <EmptyState
          title="עדיין אין תלמידים ברשימה."
          hint="מוסיפים תלמידים שלומדים אצלך באופן קבוע, ואז שיעור שבועי לכל אחד מהם."
        />
      ) : null}
      {active.length > 0 ? (
        <View style={styles.list}>
          <SectionHeader>{`פעילים (${active.length})`}</SectionHeader>
          {active.map(row)}
        </View>
      ) : null}
      {former.length > 0 ? (
        <View style={styles.list}>
          <SectionHeader>{`לשעבר (${former.length})`}</SectionHeader>
          {former.map(row)}
        </View>
      ) : null}
      {sheet ? (
        <TutorStudentSheet
          key={sheet.session}
          open={sheet.open}
          onClose={() => setSheet((s) => (s ? { ...s, open: false } : null))}
          tutorId={tutorId}
          student={null}
          onSaved={load}
        />
      ) : null}
    </Shell>
  );
}

const styles = StyleSheet.create({
  intro: { ...type.small, color: colors.muted },
  list: { gap: space.md },
});
