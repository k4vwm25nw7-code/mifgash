import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip, ChoiceRow } from '@/components/Chip';
import { DateField } from '@/components/DateField';
import { Field } from '@/components/Field';
import { BottomSheet } from '@/components/LazySheet';
import { Banner, GroupLabel } from '@/components/Section';
import { colors, fonts, space, type, ui } from '@/components/theme';
import { endLessonSeries, saveLessonSeries } from '@/lib/api';
import {
  addDays,
  DAY_END_MIN,
  defaultSeriesStart,
  formatTimeOfDay,
  LESSON_MINUTES,
  mapLessonError,
  outsideHours,
  parseDay,
  parseTimeOfDay,
  seriesEndDay,
  WEEKDAYS,
  type AvailabilityRule,
  type LessonSeries,
  type LessonType,
} from '@/lib/domain';
import { formatDayLabel } from '@/lib/format';

type Props = {
  open: boolean;
  onClose: () => void;
  studentId: string;
  // null adds a new weekly lesson.
  series: LessonSeries | null;
  lessonTypes: readonly LessonType[];
  rules: readonly Pick<AvailabilityRule, 'weekday' | 'start_min' | 'end_min'>[];
  today: string;
  now: Date;
  onSaved: (message: string) => void;
};

// Add, change or end a weekly lesson: day, start time, length, first day.
export function SeriesSheet({ open, onClose, studentId, series, lessonTypes, rules, today, now, onSaved }: Props) {
  const started = !!series && series.first_day < today;
  // A new lesson opens inside the working hours, not at a fixed hour.
  const [start] = useState(() =>
    series ? { weekday: series.weekday, startMin: series.start_min } : defaultSeriesStart(rules, 60),
  );
  const [weekday, setWeekday] = useState(start.weekday);
  const [time, setTime] = useState(formatTimeOfDay(start.startMin));
  const [minutes, setMinutes] = useState(series?.minutes ?? 60);
  // Saving outside the working hours needs a tap on purpose.
  const [allowOutside, setAllowOutside] = useState(false);
  const [lessonTypeId, setLessonTypeId] = useState<string | null>(series?.lesson_type_id ?? null);
  const [firstDay, setFirstDay] = useState(series && !started ? series.first_day : today);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startMin = parseTimeOfDay(time);
  const timeError =
    startMin === null || startMin >= DAY_END_MIN
      ? 'יש להזין שעה בין 06:00 ל-23:45, ברבעי שעה'
      : startMin + minutes > DAY_END_MIN
        ? 'השיעור צריך להסתיים עד 24:00'
        : undefined;
  const day = parseDay(firstDay);
  const dayError = day ? undefined : 'יש לבחור תאריך';
  const warnHours = startMin !== null && !timeError && outsideHours(weekday, startMin, minutes, rules);

  function requestClose() {
    if (busy) return;
    onClose();
  }

  async function run(action: () => Promise<unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      onSaved(message);
      onClose();
    } catch (e) {
      setError(mapLessonError(e instanceof Error ? e.message : ''));
    } finally {
      setBusy(false);
    }
  }

  const blockedByHours = warnHours && !allowOutside;
  const save = () => {
    if (timeError || !day || startMin === null || blockedByHours) return;
    void run(
      () => saveLessonSeries({ id: series?.id ?? null, studentId, weekday, startMin, minutes, lessonTypeId, firstDay: day }),
      series ? 'השיעור הקבוע עודכן' : 'השיעור הקבוע נוסף',
    );
  };
  const end = () => {
    if (!series) return;
    void run(() => endLessonSeries(series.id, seriesEndDay(series, now)), 'השיעור הקבוע הסתיים');
  };

  return (
    <BottomSheet
      open={open}
      onClose={requestClose}
      title={series ? 'עריכת שיעור קבוע' : 'שיעור קבוע חדש'}
      tall>
      <View style={styles.body}>
        <View style={styles.group}>
          <GroupLabel>יום בשבוע</GroupLabel>
          <ChoiceRow label="יום בשבוע">
            {WEEKDAYS.map((name, i) => (
              <Chip kind="radio" key={name} label={name} selected={weekday === i} onPress={() => setWeekday(i)} />
            ))}
          </ChoiceRow>
        </View>
        <Field
          label="שעת התחלה"
          value={time}
          onChangeText={setTime}
          placeholder={formatTimeOfDay(start.startMin)}
          inputMode="numeric"
          keyboardType="numbers-and-punctuation"
          error={time.trim() ? timeError : 'יש להזין שעה'}
          style={styles.ltr}
        />
        {lessonTypes.length > 0 ? (
          <View style={styles.group}>
            <GroupLabel>סוג שיעור (לא חובה)</GroupLabel>
            <ChoiceRow label="סוג שיעור">
              <Chip kind="radio" label="ללא" selected={lessonTypeId === null} onPress={() => setLessonTypeId(null)} />
              {lessonTypes.map((t) => (
                <Chip
                  key={t.id}
                  kind="radio"
                  label={t.name}
                  selected={lessonTypeId === t.id}
                  onPress={() => {
                    setLessonTypeId(t.id);
                    setMinutes(t.minutes);
                  }}
                />
              ))}
            </ChoiceRow>
          </View>
        ) : null}
        <View style={styles.group}>
          <GroupLabel>אורך השיעור (דקות)</GroupLabel>
          <ChoiceRow label="אורך השיעור בדקות">
            {LESSON_MINUTES.map((m) => (
              <Chip kind="radio" key={m} label={String(m)} selected={minutes === m} onPress={() => setMinutes(m)} />
            ))}
          </ChoiceRow>
        </View>
        <DateField
          label="החל מתאריך"
          value={firstDay}
          onChange={setFirstDay}
          min={today}
          error={dayError}
        />
        {started ? (
          <Text style={ui.muted}>השינוי חל מהיום והלאה. שיעורים שכבר היו נשארים כמו שהם.</Text>
        ) : null}
        {warnHours ? (
          <View style={styles.group}>
            <Banner tone="warning" message="השעה מחוץ לשעות הפעילות שלך." />
            <Chip label="לשמור מחוץ לשעות הפעילות" selected={allowOutside} onPress={() => setAllowOutside((v) => !v)} />
          </View>
        ) : null}
        <Text style={ui.muted}>השעה הזו לא תוצע להזמנה באפליקציה.</Text>
        {error ? <Banner tone="danger" message={error} /> : null}
        {confirmEnd && series ? (
          <View style={styles.confirm}>
            <Text style={styles.confirmText}>
              לסיים את השיעור הקבוע? שיעורים שכבר היו יישארו ברשימה, ומ
              {formatDayLabel(addDays(seriesEndDay(series, now), 1))} לא יהיו שיעורים נוספים.
            </Text>
            <View style={ui.row}>
              <Button title="כן, לסיים" variant="destructive" onPress={end} busy={busy} disabled={busy} />
              <Button title="חזרה" variant="secondary" onPress={() => setConfirmEnd(false)} disabled={busy} />
            </View>
          </View>
        ) : (
          <View style={ui.row}>
            <Button title="שמירה" onPress={save} busy={busy} disabled={busy || !!timeError || !day || blockedByHours} />
            {series ? (
              <Button
                title="סיום השיעור הקבוע"
                variant="destructive"
                onPress={() => setConfirmEnd(true)}
                disabled={busy}
              />
            ) : (
              <Button title="חזרה" variant="secondary" onPress={requestClose} disabled={busy} />
            )}
          </View>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  group: { gap: space.sm },
  ltr: { textAlign: 'left', writingDirection: 'ltr' },
  confirm: { gap: space.md },
  confirmText: { ...type.body, fontWeight: fonts.medium, color: colors.text },
});
