import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { PaymentToggle } from '@/components/LessonExtras';
import { Button } from '@/components/Button';
import { Enter } from '@/components/Enter';
import { BottomSheet } from '@/components/LazySheet';
import { LessonNoteSheet } from '@/components/LessonNoteSheet';
import { PunchCard } from '@/components/PunchCard';
import { AutoHideNotice } from '@/components/AutoHideNotice';
import { backTo, ScreenShell } from '@/components/ScreenShell';
import { Banner, Section } from '@/components/Section';
import { SeriesSheet } from '@/components/SeriesSheet';
import { SignInPrompt } from '@/components/SignInPrompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { TutorStudentSheet } from '@/components/TutorStudentSheet';
import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import {
  deleteTutorStudent,
  getCalendar,
  getTutorStudent,
  listLessonEntries,
  listLessonMarks,
  listLessonSeries,
  saveLessonNote,
  setLessonMark,
  setStudentPunch,
  updateTutorStudent,
  type Calendar,
  type LessonMarkRow,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  activeSeries,
  addDays,
  bookingShareLine,
  expandSeries,
  formatIsraeliPhone,
  jerusalemDay,
  mapLessonError,
  mapPunchError,
  punchPair,
  shortTutorUrl,
  suggestedPunch,
  studentLessons,
  WEEKDAYS,
  type LessonEntry,
  type LessonMark,
  type LessonSeries,
  type Occurrence,
  type TutorStudent,
} from '@/lib/domain';
import { formatDayLabel, formatMinutesRange, formatTimeRange } from '@/lib/format';
import { publicBase, usePublicOrigin } from '@/lib/publicUrl';
import { shareLink, type ShareResult } from '@/lib/share';
import { useNow } from '@/lib/useNow';

// Upcoming lessons shown ahead, and past lessons per page.
const UPCOMING_WEEKS = 8;
const PAST_PAGE = 20;

type Data = {
  student: TutorStudent;
  series: LessonSeries[];
  entries: LessonEntry[];
  marks: LessonMarkRow[];
  calendar: Calendar;
};
type Mount<T> = { value: T; open: boolean; session: number };

function Shell({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <ScreenShell title={title} subtitle="כרטיס תלמיד" back={backTo('/dashboard')}>
      {children}
    </ScreenShell>
  );
}

async function fetchData(tutorId: string, id: string): Promise<Data | null> {
  const student = await getTutorStudent(id);
  if (!student) return null;
  const [series, calendar] = await Promise.all([listLessonSeries({ tutorId, studentId: id }), getCalendar(tutorId)]);
  const seriesIds = series.map((s) => s.id);
  const [entries, marks] = await Promise.all([
    listLessonEntries({ tutorId, seriesIds }),
    listLessonMarks(seriesIds),
  ]);
  return { student, series, entries, marks, calendar };
}

export default function TutorStudentScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session, loading, role, roleLoading } = useAuth();
  if (loading || (session && roleLoading)) {
    return (
      <Shell>
        <LoadingState label="טוענים את כרטיס התלמיד" />
      </Shell>
    );
  }
  if (!session) {
    return (
      <Shell>
        <SignInPrompt message="כדי לראות את כרטיס התלמיד יש להתחבר." />
      </Shell>
    );
  }
  if (role !== 'tutor' || !id) {
    return (
      <Shell>
        <EmptyState title="הכרטיס לא נמצא." action={{ title: 'לרשימת התלמידים', onPress: toList }} />
      </Shell>
    );
  }
  return <StudentCard key={`${session.user.id}:${id}`} tutorId={session.user.id} id={id} />;
}

const toList = () => router.replace('/tutor-students');

function StudentCard({ tutorId, id }: { tutorId: string; id: string }) {
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [markBusy, setMarkBusy] = useState<string | null>(null);
  const [pastShown, setPastShown] = useState(PAST_PAGE);
  const [editing, setEditing] = useState<Mount<null> | null>(null);
  const [seriesSheet, setSeriesSheet] = useState<Mount<LessonSeries | null> | null>(null);
  const [note, setNote] = useState<Mount<Occurrence> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Mount<null> | null>(null);
  const [confirmPunch, setConfirmPunch] = useState<Mount<null> | null>(null);
  const [shareResult, setShareResult] = useState<ShareResult>(null);
  const origin = usePublicOrigin();
  const session = useRef(0);
  const latest = useRef(0);
  const punchLock = useRef(false);
  const clock = useNow();

  const load = useCallback(() => {
    const request = ++latest.current;
    fetchData(tutorId, id).then(
      (loaded) => {
        if (request !== latest.current) return;
        setData(loaded);
        setLoadError(false);
      },
      () => request === latest.current && setLoadError(true),
    );
  }, [tutorId, id]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        latest.current++;
      };
    }, [load]),
  );

  const mount = <T,>(value: T): Mount<T> => ({ value, open: true, session: ++session.current });
  const close = <T,>(m: Mount<T> | null) => (m ? { ...m, open: false } : null);

  if (data === undefined || !clock) {
    return (
      <Shell>
        {loadError ? (
          <ErrorState message="לא הצלחנו לטעון את כרטיס התלמיד" onRetry={load} />
        ) : (
          <LoadingState label="טוענים את כרטיס התלמיד" />
        )}
      </Shell>
    );
  }
  if (data === null) {
    return (
      <Shell>
        <EmptyState title="הכרטיס לא נמצא." action={{ title: 'לרשימת התלמידים', onPress: toList }} />
      </Shell>
    );
  }

  const { student, series, entries, marks, calendar } = data;
  const markOf = new Map(marks.map((m) => [`${m.series_id}|${m.occurrence_day}`, m.mark]));
  const today = jerusalemDay(clock);
  const shareUrl = origin ? shortTutorUrl(origin, publicBase(), tutorId) : null;
  const running = activeSeries(series, today);
  const firstDay = series.reduce((min, s) => (s.first_day < min ? s.first_day : min), today);
  const all = expandSeries(series, entries, calendar.timeOff, firstDay, addDays(today, UPCOMING_WEEKS * 7));
  const lessons = studentLessons(all, clock);
  const upcoming = student.active ? lessons.upcoming : [];
  const typeName = (typeId: string | null) => calendar.lessonTypes.find((t) => t.id === typeId)?.name;

  async function act(action: () => Promise<unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(message);
      load();
    } catch (e) {
      setError(mapLessonError(e instanceof Error ? e.message : ''));
    } finally {
      setBusy(false);
    }
  }

  async function changePunch(action: () => Promise<unknown>, message: string | null) {
    if (busy || markBusy || punchLock.current) return;
    punchLock.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      if (message) setNotice(message);
      setConfirmPunch(close);
      const request = ++latest.current;
      try {
        const loaded = await fetchData(tutorId, id);
        if (request === latest.current) {
          setData(loaded);
          setLoadError(false);
        }
      } catch {
        if (request === latest.current) setLoadError(true);
      }
    } catch (e) {
      setError(mapPunchError(e instanceof Error ? e.message : ''));
    } finally {
      punchLock.current = false;
      setBusy(false);
    }
  }

  async function sendLink() {
    if (!shareUrl) return;
    setShareResult(null);
    setShareResult(await shareLink('הדף שלי ב־Leenk', shareUrl, bookingShareLine()));
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteTutorStudent(student.id);
      toList();
    } catch {
      setError('המחיקה נכשלה. נסו שוב.');
      setBusy(false);
    }
  }

  async function setMark(o: Occurrence, mark: LessonMark | null) {
    const key = `${o.seriesId}|${o.day}`;
    if (busy || markBusy) return;
    setMarkBusy(key);
    setError(null);
    try {
      await setLessonMark(o.seriesId, o.day, mark);
    } catch {
      setError('עדכון הסימון נכשל. נסו שוב.');
      setMarkBusy((current) => (current === key ? null : current));
      return;
    }
    const request = ++latest.current;
    try {
      const loaded = await fetchData(tutorId, id);
      if (request === latest.current) {
        setData(loaded);
        setLoadError(false);
      }
    } catch {
      if (request === latest.current) setLoadError(true);
    } finally {
      setMarkBusy((current) => (current === key ? null : current));
    }
  }

  const lessonRow = (o: Occurrence, i: number, past: boolean) => {
    const key = `${o.seriesId}|${o.day}`;
    return (
      <Enter key={key} index={i}>
        <View style={[styles.lesson, o.cancelled && styles.lessonCancelled]}>
          <View style={styles.lessonHead}>
            <Text style={[styles.lessonWhen, o.cancelled && styles.struck]}>
              {formatDayLabel(jerusalemDay(new Date(o.start)))} · {formatTimeRange(o.start, o.end)}
            </Text>
            {o.cancelled ? <Badge label="בוטל" tone="notice" /> : o.moved ? <Badge label="הועבר" /> : null}
          </View>
          {o.note ? <Text style={styles.note}>{o.note}</Text> : null}
          {past && !o.cancelled ? (
            <PaymentToggle
              value={markOf.get(key) ?? null}
              ended
              onChange={(mark) => void setMark(o, mark)}
              busy={busy || markBusy === key}
            />
          ) : null}
          <View style={ui.row}>
            <Button
              title={o.note ? 'עריכת הערה' : 'הוספת הערה'}
              variant="ghost"
              onPress={() => setNote(mount(o))}
              disabled={busy || markBusy === key}
            />
          </View>
        </View>
      </Enter>
    );
  };

  return (
    <Shell title={student.name}>
      {loadError ? <ErrorState message="לא הצלחנו לרענן את הכרטיס" onRetry={load} /> : null}
      {notice ? (
        <AutoHideNotice noticeKey={notice} onHide={() => setNotice(null)}>
          <Enter>
            <Banner tone="success" message={notice} />
          </Enter>
        </AutoHideNotice>
      ) : null}
      {error ? <Banner tone="danger" message={error} /> : null}
      {!student.active ? (
        <Banner tone="info" message="ברשימת התלמידים לשעבר. השיעורים הקבועים לא מופיעים ביומן." />
      ) : null}

      <Section title="פרטי קשר">
        <Detail label="טלפון" value={student.phone ? formatIsraeliPhone(student.phone) : null} />
        <Detail label="הורה" value={student.parent_name || null} />
        <Detail label="טלפון של ההורה" value={student.parent_phone ? formatIsraeliPhone(student.parent_phone) : null} />
        <View style={ui.row}>
          <Button title="עריכת פרטים" variant="secondary" onPress={() => setEditing(mount(null))} disabled={busy} />
          <Button title="שליחת קישור" variant="secondary" onPress={() => void sendLink()} disabled={!shareUrl} />
        </View>
        {shareResult === 'copied' ? <Text style={styles.shareOk}>הקישור הועתק</Text> : null}
        {shareResult === 'shared' ? <Text style={styles.shareOk}>הקישור שותף</Text> : null}
        {shareResult === 'failed' ? <Text style={ui.error}>השליחה נכשלה. נסו שוב.</Text> : null}
      </Section>

      <PunchCard
        key={student.punch_size == null ? 'none' : 'card'}
        punch={punchPair(student.punch_size, student.punch_remaining)}
        suggested={suggestedPunch(running, calendar.lessonTypes)}
        busy={busy || markBusy !== null}
        onOpen={(size) => void changePunch(() => setStudentPunch(student.id, 'open', size), 'הכרטיסייה נפתחה')}
        onAdjust={(delta) => void changePunch(() => setStudentPunch(student.id, delta === 1 ? 'up' : 'down'), null)}
        onRenew={() => void changePunch(() => setStudentPunch(student.id, 'renew'), 'נפתחה כרטיסייה חדשה')}
        onRemove={() => setConfirmPunch(mount(null))}
      />

      <Section title="שיעורים קבועים" hint="השעות האלה לא מוצעות להזמנה באפליקציה.">
        {running.length === 0 ? <Text style={ui.muted}>אין שיעור קבוע כרגע.</Text> : null}
        {running.map((s) => (
          <View key={s.id} style={styles.series}>
            <View style={styles.seriesText}>
              <Text style={styles.seriesWhen}>
                יום {WEEKDAYS[s.weekday]} · {formatMinutesRange(s.start_min, s.minutes)}
              </Text>
              <Text style={ui.muted}>
                {[
                  typeName(s.lesson_type_id),
                  s.first_day > today ? `החל מ${formatDayLabel(s.first_day)}` : null,
                  s.last_day ? `עד ${formatDayLabel(s.last_day)}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || `${s.minutes} דקות`}
              </Text>
            </View>
            {student.active ? (
              <Button
                title="עריכה"
                variant="secondary"
                onPress={() => setSeriesSheet(mount<LessonSeries | null>(s))}
                disabled={busy}
              />
            ) : null}
          </View>
        ))}
        {student.active ? (
          <View style={ui.row}>
            <Button
              title="הוספת שיעור קבוע"
              onPress={() => setSeriesSheet(mount<LessonSeries | null>(null))}
              disabled={busy}
            />
          </View>
        ) : null}
      </Section>

      <View style={styles.list}>
        <Text role="heading" aria-level={2} style={styles.title}>
          השיעורים הבאים
        </Text>
        {upcoming.length === 0 ? <Text style={ui.muted}>אין שיעורים קרובים.</Text> : null}
        {upcoming.map((o, i) => lessonRow(o, i, false))}
      </View>

      <View style={styles.list}>
        <Text role="heading" aria-level={2} style={styles.title}>
          שיעורים קודמים
        </Text>
        {lessons.past.length === 0 ? <Text style={ui.muted}>עדיין אין שיעורים קודמים.</Text> : null}
        {lessons.past.slice(0, pastShown).map((o, i) => lessonRow(o, i, true))}
        {lessons.past.length > pastShown ? (
          <Button title="הצגת שיעורים נוספים" variant="secondary" onPress={() => setPastShown((n) => n + PAST_PAGE)} />
        ) : null}
      </View>

      <Section title="ניהול">
        <View style={ui.row}>
          <Button
            title={student.active ? 'העברה לתלמידים לשעבר' : 'החזרה לתלמידים הפעילים'}
            variant="secondary"
            onPress={() =>
              act(
                () => updateTutorStudent(student.id, { active: !student.active }),
                student.active ? 'הועבר לרשימת התלמידים לשעבר' : 'הוחזר לרשימת התלמידים הפעילים',
              )
            }
            busy={busy}
            disabled={busy}
          />
          <Button title="מחיקה" variant="destructive" onPress={() => setConfirmDelete(mount(null))} disabled={busy} />
        </View>
      </Section>

      {editing ? (
        <TutorStudentSheet
          key={editing.session}
          open={editing.open}
          onClose={() => setEditing(close)}
          tutorId={tutorId}
          student={student}
          onSaved={() => {
            setNotice('הפרטים נשמרו');
            load();
          }}
        />
      ) : null}
      {seriesSheet ? (
        <SeriesSheet
          key={seriesSheet.session}
          open={seriesSheet.open}
          onClose={() => setSeriesSheet(close)}
          studentId={student.id}
          series={seriesSheet.value}
          lessonTypes={calendar.lessonTypes}
          rules={calendar.rules}
          today={today}
          now={clock}
          onSaved={(message) => {
            setNotice(message);
            load();
          }}
        />
      ) : null}
      {note ? (
        <LessonNoteSheet
          key={note.session}
          open={note.open}
          onClose={() => setNote(close)}
          lessonLabel={`${formatDayLabel(jerusalemDay(new Date(note.value.start)))} · ${formatTimeRange(note.value.start, note.value.end)}`}
          note={note.value.note}
          onSave={async (text) => {
            await saveLessonNote(tutorId, note.value.seriesId, note.value.day, text);
            setNotice('ההערה נשמרה');
            load();
          }}
        />
      ) : null}
      {confirmPunch ? (
        <BottomSheet
          key={confirmPunch.session}
          open={confirmPunch.open}
          onClose={() => !busy && setConfirmPunch(close)}
          title="להסיר את הכרטיסייה?">
          <View style={styles.confirm}>
            <Text style={styles.confirmText}>המונה יימחק. אפשר לפתוח כרטיסייה חדשה אחר כך.</Text>
            {error ? <Banner tone="danger" message={error} /> : null}
            <View style={ui.row}>
              <Button
                title="כן, להסיר"
                variant="destructive"
                onPress={() => void changePunch(() => setStudentPunch(student.id, 'close'), 'הכרטיסייה הוסרה')}
                busy={busy}
                disabled={busy}
              />
              <Button title="חזרה" variant="secondary" onPress={() => setConfirmPunch(close)} disabled={busy} />
            </View>
          </View>
        </BottomSheet>
      ) : null}
      {confirmDelete ? (
        <BottomSheet
          key={confirmDelete.session}
          open={confirmDelete.open}
          onClose={() => !busy && setConfirmDelete(close)}
          title="למחוק מהרשימה?">
          <View style={styles.confirm}>
            <Text style={styles.confirmText}>
              המחיקה של {student.name} תמחק גם את השיעורים הקבועים ואת כל ההערות. אי אפשר לבטל את זה.
            </Text>
            <Text style={ui.muted}>כדי לשמור את ההיסטוריה אפשר להעביר לתלמידים לשעבר במקום.</Text>
            {error ? <Banner tone="danger" message={error} /> : null}
            <View style={ui.row}>
              <Button title="כן, למחוק" variant="destructive" onPress={remove} busy={busy} disabled={busy} />
              <Button title="חזרה" variant="secondary" onPress={() => setConfirmDelete(close)} disabled={busy} />
            </View>
          </View>
        </BottomSheet>
      ) : null}
    </Shell>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, !value && styles.detailEmpty]}>{value ?? 'לא צוין'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  title: { ...type.heading, color: colors.text },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, alignItems: 'baseline' },
  detailLabel: { ...type.small, color: colors.muted },
  detailValue: { ...type.body, color: colors.text, fontWeight: fonts.medium },
  detailEmpty: { color: colors.muted, fontWeight: fonts.regular },
  shareOk: { ...type.small, color: colors.success },
  series: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.primaryTint,
  },
  seriesText: { flex: 1, gap: 2, alignItems: 'flex-start' },
  seriesWhen: { ...type.label, fontWeight: fonts.bold, color: colors.text },
  lesson: { ...ui.card, gap: space.sm },
  lessonCancelled: { backgroundColor: colors.surface, boxShadow: 'none' },
  lessonHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  lessonWhen: { ...type.label, fontWeight: fonts.bold, color: colors.text },
  struck: { textDecorationLine: 'line-through', color: colors.muted },
  note: { ...type.small, color: colors.text, backgroundColor: colors.surface, borderRadius: radius.sm, padding: space.sm },
  confirm: { gap: space.md },
  confirmText: { ...type.body, fontWeight: fonts.medium, color: colors.text },
});
