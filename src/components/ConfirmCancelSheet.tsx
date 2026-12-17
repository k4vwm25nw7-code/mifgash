import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { BottomSheet } from '@/components/LazySheet';
import { haptic } from '@/components/PressableScale';
import { Banner } from '@/components/Section';
import { colors, fonts, space, type, ui } from '@/components/theme';
import { setBookingStatus, type Booking } from '@/lib/api';
import { cancelBeforeLessonPhrase, jerusalemDay, weekdayOf, WEEKDAYS } from '@/lib/domain';
import { formatShortDay, formatTimeRange } from '@/lib/format';

type Props = {
  open: boolean;
  onClose: () => void;
  booking: Booking;
  /** Who the lesson is with: the tutor on the student screen, the student on the tutor screen; empty when unnamed. */
  partyName: string;
  onCancelled: () => void;
};

export function ConfirmCancelSheet({ open, onClose, booking, partyName, onCancelled }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function requestClose() {
    if (busy) return;
    onClose();
  }

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await setBookingStatus(booking.id, 'cancelled');
      haptic('success');
      onCancelled();
      onClose();
    } catch {
      haptic('error');
      setError('הביטול נכשל. ייתכן שעבר מועד הביטול.');
    } finally {
      setBusy(false);
    }
  }

  const day = jerusalemDay(new Date(booking.starts_at));
  const weekday = WEEKDAYS[weekdayOf(day)];

  return (
    <BottomSheet open={open} onClose={requestClose} title="לבטל את השיעור?">
      <View style={styles.body}>
        <Text style={styles.bodyText}>
          האם לבטל את השיעור ביום {weekday} {formatShortDay(day)} ·{' '}
          {formatTimeRange(booking.starts_at, booking.ends_at)}
          {partyName.trim() ? ` עם ${partyName}` : ''}?
        </Text>
        <Text style={ui.muted}>{cancelBeforeLessonPhrase(booking.cancel_window_hours, { reschedule: true })}</Text>
        {error ? <Banner tone="danger" message={error} /> : null}
        <View style={ui.row}>
          <Button title="כן, לבטל" variant="destructive" onPress={confirm} busy={busy} disabled={busy} />
          <Button title="חזרה" variant="secondary" onPress={requestClose} disabled={busy} />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  bodyText: { ...type.body, color: colors.text, fontWeight: fonts.medium },
});
