import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { BottomSheet } from '@/components/LazySheet';
import { colors, fonts, space, type, ui } from '@/components/theme';
import { REJECTION_REASON_MAX, rejectionReasonError, trimRejectionReason } from '@/lib/domain';

type Props = {
  open: boolean;
  onClose: () => void;
  tutorName: string;
  /** Rejects the tutor; reports its own errors and never throws. */
  onConfirm: (reason: string | null) => Promise<void>;
};

export function ConfirmRejectSheet({ open, onClose, tutorName, onConfirm }: Props) {
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);

  function requestClose() {
    if (busy) return;
    onClose();
  }

  async function confirm() {
    if (busy) return;
    const validation = rejectionReasonError(reason);
    if (validation) {
      setFieldError(`עד ${REJECTION_REASON_MAX} תווים`);
      return;
    }
    setFieldError(null);
    setBusy(true);
    try {
      await onConfirm(trimRejectionReason(reason));
    } finally {
      setBusy(false);
    }
    onClose();
  }

  return (
    <BottomSheet open={open} onClose={requestClose} title="לדחות את הפרופיל?">
      <View style={styles.body}>
        <Text style={styles.bodyText}>הפרופיל של {tutorName} יסומן כלא מאושר.</Text>
        <Field
          label="סיבת הדחייה (לא חובה)"
          hint="תוצג למורה בלבד"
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
        <View style={ui.row}>
          <Button title="דחיית הפרופיל" variant="destructive" onPress={confirm} busy={busy} disabled={busy} />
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