import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Enter } from '@/components/Enter';
import { BottomSheet } from '@/components/LazySheet';
import { haptic } from '@/components/PressableScale';
import { Banner } from '@/components/Section';
import { SlotPicker, SlotsSkeleton } from '@/components/SlotPicker';
import { colors, fonts, space, type, ui } from '@/components/theme';
import { rescheduleBooking, type Booking, type BookingResult, type Calendar } from '@/lib/api';
import { cancelBeforeLessonPhrase, jerusalemDay, mapBookingError, type Tutor } from '@/lib/domain';
import { blockedBookingMessage } from '@/lib/moderation';
import { formatDayLabel, formatTimeRange } from '@/lib/format';

type Props = {
  open: boolean;
  onClose: () => void;
  booking: Booking;
  tutor: Tutor | null;
  calendar: Calendar | null;
  onMoved: (result: BookingResult, startsAt: string) => void;
};

export function MoveLessonSheet({ open, onClose, booking, tutor, calendar, onMoved }: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerKey, setPickerKey] = useState(0);

  const lessonType = calendar?.lessonTypes.find((t) => t.id === booking.lesson_type_id);

  function requestClose() {
    if (busy) return;
    onClose();
  }

  async function confirm() {
    if (!picked || !tutor || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await rescheduleBooking(booking.id, picked);
      haptic('success');
      onMoved(result, picked);
      onClose();
    } catch (e) {
      haptic('error');
      const message = e instanceof Error ? e.message : '';
      setError(blockedBookingMessage(message) ?? mapBookingError(message, true));
      setStep(1);
      setPickerKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  const confirmEnd =
    picked && lessonType ? new Date(Date.parse(picked) + lessonType.minutes * 60_000).toISOString() : null;

  return (
    <BottomSheet open={open} onClose={requestClose} title="העברת השיעור" tall>
      {error ? <Banner tone="danger" message={error} /> : null}
      {step === 1 ? (
        tutor && calendar && lessonType ? (
          <SlotPicker
            key={pickerKey}
            tutorId={tutor.id}
            settings={tutor}
            lessonType={lessonType}
            rules={calendar.rules}
            timeOff={calendar.timeOff}
            excludeStart={booking.starts_at}
            onSelect={(start) => {
              setPicked(start);
              setStep(2);
              setError(null);
            }}
          />
        ) : (
          <SlotsSkeleton />
        )
      ) : picked && tutor && confirmEnd ? (
        <Enter>
          <View style={styles.confirm}>
            <Text style={styles.confirmText}>
              להעביר את השיעור ל{formatDayLabel(jerusalemDay(new Date(picked)))} ·{' '}
              {formatTimeRange(picked, confirmEnd)} עם {tutor.display_name}?
            </Text>
            <Text style={ui.muted}>{cancelBeforeLessonPhrase(booking.cancel_window_hours, { reschedule: true })}</Text>
            <View style={ui.row}>
              <Button title="העברה למועד הזה" onPress={confirm} busy={busy} disabled={busy} />
              <Button
                title="חזרה"
                variant="secondary"
                onPress={() => {
                  setStep(1);
                  setError(null);
                }}
                disabled={busy}
              />
            </View>
          </View>
        </Enter>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  confirm: { gap: space.md },
  confirmText: { ...type.body, fontWeight: fonts.medium, color: colors.text },
});
