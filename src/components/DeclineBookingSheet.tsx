import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { BottomSheet } from '@/components/LazySheet';
import { haptic } from '@/components/PressableScale';
import { Banner } from '@/components/Section';
import { colors, fonts, space, type, ui } from '@/components/theme';
import { declineBooking, type Booking } from '@/lib/api';
import { jerusalemDay, REJECTION_REASON_MAX, rejectionReasonError, trimRejectionReason, weekdayOf, WEEKDAYS } from '@/lib/domain';
import { formatShortDay, formatTimeRange } from '@/lib/format';

type Props = {
  open: boolean;
  onClose: () => void;
  booking: Booking;
  /** The student's name; empty when unnamed. */
  partyName: string;
  onDeclined: () => void;
};

// The tutor declines a pending request only from here, so a stray tap on
// "דחייה" never declines; the optional reason is shown to the student.
export function DeclineBookingSheet({ open, onClose, booking, partyName, onDeclined }: Props) {
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function requestClose() {
    if (busy) return;
    onClose();
  }

  async function confirm() {
    if (busy) return;
    if (rejectionReasonError(reason)) {
      setFieldError(`עד ${REJECTION_REASON_MAX} תווים`);
      return;
    }
    setFieldError(null);
    setError(null);
    setBusy(true);
    try {
      await declineBooking(booking.id, trimRejectionReason(reason));
      haptic('success');
      onDeclined();
    } catch {
      haptic('error');
      setError('הדחייה נכשלה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  }

  const day = jerusalemDay(new Date(booking.starts_at));
  const weekday = WEEKDAYS[weekdayOf(day)];

  return (
    <BottomSheet open={open} onClose={requestClose} title="לדחות את הבקשה?">
      <View style={styles.body}>
        <Text style={styles.bodyText}>
          הבקשה לשיעור ביום {weekday} {formatShortDay(day)} · {formatTimeRange(booking.starts_at, booking.ends_at)}
          {partyName.trim() ? ` עם ${partyName}` : ''} תידחה.
        </Text>
        <Field
          label="סיבת הדחייה (לא חובה)"
          hint="תוצג עם הבקשה שנדחתה"
          value={reason}
          onChangeText={(text) => {
            setReason(text);
            if (fieldError) setFieldError(null);
          }}
          multiline
          maxLength={REJECTION_REASON_MAX}
          error={fieldError ?? undefined}
          editable={!busy}
        />
        {error ? <Banner tone="danger" message={error} /> : null}
        <View style={ui.row}>
          <Button title="דחייה" variant="destructive" onPress={confirm} busy={busy} disabled={busy} />
          <Button title="ביטול" variant="secondary" onPress={requestClose} disabled={busy} />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  bodyText: { ...type.body, color: colors.text, fontWeight: fonts.medium },
});
