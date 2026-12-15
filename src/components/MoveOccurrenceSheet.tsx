import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { DateField } from '@/components/DateField';
import { Field } from '@/components/Field';
import { BottomSheet } from '@/components/LazySheet';
import { Banner } from '@/components/Section';
import { colors, fonts, space, type, ui } from '@/components/theme';
import { setSeriesOccurrence } from '@/lib/api';
import {
  DAY_END_MIN,
  formatTimeOfDay,
  jerusalemParts,
  mapLessonError,
  occurrenceConflicts,
  outsideHours,
  parseDay,
  parseTimeOfDay,
  weekdayOf,
  zonedToUtc,
  type AvailabilityRule,
  type BusyRange,
  type Occurrence,
} from '@/lib/domain';
import { formatDayLabel, formatTimeRange } from '@/lib/format';

type Props = {
  open: boolean;
  onClose: () => void;
  occurrence: Occurrence;
  studentName: string;
  // Busy ranges around a day (bookings and other lessons), without this lesson.
  busyAround: (day: string) => BusyRange[];
  bufferMin: number;
  rules: readonly Pick<AvailabilityRule, 'weekday' | 'start_min' | 'end_min'>[];
  today: string;
  now: Date;
  onMoved: (message: string, slot: { start: string; end: string }) => void;
};

// Moves one lesson of a weekly series to another day or time; the rest of the
// series stays as it is.
export function MoveOccurrenceSheet(props: Props) {
  const { open, onClose, occurrence, studentName, busyAround, bufferMin, rules, today, now, onMoved } = props;
  const current = jerusalemParts(new Date(occurrence.start));
  const [date, setDate] = useState(current.day);
  const [time, setTime] = useState(formatTimeOfDay(current.hour * 60 + current.minute));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const day = parseDay(date);
  const startMin = parseTimeOfDay(time);
  const minutes = occurrence.minutes;
  const timeError =
    startMin === null || startMin >= DAY_END_MIN
      ? 'יש להזין שעה בין 06:00 ל-23:45, ברבעי שעה'
      : startMin + minutes > DAY_END_MIN
        ? 'השיעור צריך להסתיים עד 24:00'
        : undefined;
  const start = day && startMin !== null && !timeError ? zonedToUtc(day, startMin) : null;
  const past = start !== null && start.getTime() <= now.getTime();
  const conflicts = start && !past ? occurrenceConflicts({ start: start.toISOString(), minutes }, bufferMin, busyAround(day!)) : [];
  const unchanged = start !== null && start.toISOString() === occurrence.start;
  const warnHours = start !== null && day !== null && startMin !== null && outsideHours(weekdayOf(day), startMin, minutes, rules);

  function requestClose() {
    if (busy) return;
    onClose();
  }

  async function save() {
    if (!start || past || conflicts.length > 0 || unchanged || busy) return;
    setBusy(true);
    setError(null);
    try {
      await setSeriesOccurrence(occurrence.seriesId, occurrence.day, { cancelled: false, movedTo: start.toISOString() });
      const end = new Date(start.getTime() + minutes * 60_000);
      onMoved(`השיעור הועבר ל${formatDayLabel(day!)} · ${formatTimeRange(start, end)}`, {
        start: start.toISOString(),
        end: end.toISOString(),
      });
      onClose();
    } catch (e) {
      setError(mapLessonError(e instanceof Error ? e.message : ''));
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet open={open} onClose={requestClose} title="העברת השיעור">
      <View style={styles.body}>
        <Text style={styles.lesson}>
          {studentName} · {formatDayLabel(current.day)} · {formatTimeRange(occurrence.start, occurrence.end)}
        </Text>
        <DateField label="תאריך" value={date} onChange={setDate} min={today} error={day ? undefined : 'יש לבחור תאריך'} />
        <Field
          label="שעת התחלה"
          value={time}
          onChangeText={setTime}
          placeholder="16:00"
          inputMode="numeric"
          keyboardType="numbers-and-punctuation"
          error={timeError}
          style={styles.ltr}
        />
        {past ? <Banner tone="warning" message="המועד הזה כבר עבר." /> : null}
        {conflicts.length > 0 ? (
          <Banner tone="warning" message="המועד חופף לשיעור אחר או להזמנה. כדאי לבחור זמן אחר." />
        ) : null}
        {warnHours && !past && conflicts.length === 0 ? (
          <Banner tone="info" message="המועד מחוץ לשעות הפעילות. אפשר להעביר בכל זאת." />
        ) : null}
        {error ? <Banner tone="danger" message={error} /> : null}
        <View style={ui.row}>
          <Button
            title="העברה למועד הזה"
            onPress={save}
            busy={busy}
            disabled={busy || !start || past || unchanged || conflicts.length > 0}
          />
          <Button title="חזרה" variant="secondary" onPress={requestClose} disabled={busy} />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  lesson: { ...type.body, fontWeight: fonts.medium, color: colors.text },
  ltr: { textAlign: 'left', writingDirection: 'ltr' },
});
