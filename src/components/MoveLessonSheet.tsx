import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Enter } from '@/components/Enter';
import { BottomSheet } from '@/components/LazySheet';
import { Banner } from '@/components/Section';
import { SlotPicker } from '@/components/SlotPicker';
import { LoadingState } from '@/components/States';
import { Skeleton, useShimmer } from '@/components/Skeleton';
import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import { rescheduleBooking, type Booking, type BookingResult, type Calendar } from '@/lib/api';
import { cancelBeforeLessonPhrase, jerusalemDay, mapBookingError, type Tutor } from '@/lib/domain';
import { formatDayLabel, formatTimeRange } from '@/lib/format';

type Props = {
  open: boolean;
  onClose: () => void;
  booking: Booking;
  tutor: Tutor | null;
  calendar: Calendar | null;
  onMoved: (result: BookingResult, startsAt: string) => void;
};

function PickerSkeleton() {
  const shimmer = useShimmer();
  return (
    <LoadingState label="טוענים מועדים פנויים">
      <View style={styles.skeletonWrap}>
        <View style={styles.skeletonStrip}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} shimmer={shimmer} style={styles.skeletonDay} />
          ))}
        </View>
        <Skeleton shimmer={shimmer} style={styles.skeletonCaption} />
        <View style={styles.skeletonGrid}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} shimmer={shimmer} style={styles.skeletonSlot} />
          ))}
        </View>
      </View>
    </LoadingState>
  );
}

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
      onMoved(result, picked);
      onClose();
    } catch (e) {
      setError(mapBookingError(e instanceof Error ? e.message : '', true));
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
          <PickerSkeleton />
        )
      ) : picked && tutor && confirmEnd ? (
        <Enter>
          <View style={styles.confirm}>
            <Text style={styles.confirmText}>
              להעביר את השיעור ל{formatDayLabel(jerusalemDay(new Date(picked)))} ·{' '}
              {formatTimeRange(picked, confirmEnd)} עם {tutor.display_name}?
            </Text>
            <Text style={ui.muted}>{cancelBeforeLessonPhrase(tutor.cancel_window_hours, { reschedule: true })}</Text>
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
  skeletonWrap: { gap: space.md },
  skeletonStrip: { flexDirection: 'row', gap: space.sm },
  skeletonDay: { width: 58, height: 60, borderRadius: radius.lg },
  skeletonCaption: { width: 160, height: 12 },
  skeletonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  skeletonSlot: { width: 76, height: 44, borderRadius: radius.pill },
});