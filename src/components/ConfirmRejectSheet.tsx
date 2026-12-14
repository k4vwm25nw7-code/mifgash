import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { BottomSheet } from '@/components/LazySheet';
import { colors, fonts, space, type, ui } from '@/components/theme';

type Props = {
  open: boolean;
  onClose: () => void;
  tutorName: string;
  /** Rejects the tutor; reports its own errors and never throws. */
  onConfirm: () => Promise<void>;
};

export function ConfirmRejectSheet({ open, onClose, tutorName, onConfirm }: Props) {
  const [busy, setBusy] = useState(false);

  function requestClose() {
    if (busy) return;
    onClose();
  }

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
    onClose();
  }

  return (
    <BottomSheet open={open} onClose={requestClose} title="לדחות את הפרופיל?">
      <View style={styles.body}>
        <Text style={styles.bodyText}>הפרופיל של {tutorName} יסומן כלא מאושר.</Text>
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
