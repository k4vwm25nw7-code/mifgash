import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  formatPackage,
  PACKAGE_PAYMENT_NOTE,
  parsePunchSize,
  punchHint,
  punchLine,
  type PunchState,
  type PunchSuggestion,
} from '@/lib/domain';

import { Button } from './Button';
import { Field } from './Field';
import { Section } from './Section';
import { colors, fonts, space, type, ui } from './theme';

type Props = {
  punch: PunchState | null;
  suggested: PunchSuggestion | null;
  busy: boolean;
  onOpen: (size: number) => void;
  onAdjust: (delta: -1 | 1) => void;
  onRenew: () => void;
  onRemove: () => void;
};

// Manual punch counter. A display-only package fills the size when one size fits.
export function PunchCard({ punch, suggested, busy, onOpen, onAdjust, onRenew, onRemove }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const [sizeError, setSizeError] = useState<string | null>(null);
  const shown = draft ?? (suggested ? String(suggested.sessions) : '');
  const packageHint =
    suggested == null
      ? undefined
      : suggested.priceIls != null
        ? formatPackage(suggested.sessions, suggested.priceIls)
        : `כרטיסייה של ${suggested.sessions}`;

  function open() {
    const parsed = parsePunchSize(shown);
    if (typeof parsed !== 'number') {
      setSizeError(parsed.error);
      return;
    }
    setSizeError(null);
    onOpen(parsed);
  }

  return (
    <Section title="כרטיסייה" hint={`מונה ידני, בלי הורדה אוטומטית. ${PACKAGE_PAYMENT_NOTE}`}>
      {punch ? (
        <View style={styles.open}>
          <Text style={styles.line} accessibilityLiveRegion="polite">
            {punchLine(punch.remaining, punch.size)}
          </Text>
          {punchHint(punch.remaining) ? <Text style={styles.hint}>{punchHint(punch.remaining)}</Text> : null}
          <View style={ui.row}>
            <Button
              title="−"
              accessibilityLabel="הפחתת מפגש"
              variant="secondary"
              onPress={() => onAdjust(-1)}
              disabled={busy || punch.remaining <= 0}
            />
            <Button
              title="+"
              accessibilityLabel="הוספת מפגש"
              variant="secondary"
              onPress={() => onAdjust(1)}
              disabled={busy || punch.remaining >= punch.size}
            />
          </View>
          <View style={ui.row}>
            <Button
              title="כרטיסייה חדשה"
              variant={punch.remaining <= 1 ? 'primary' : 'secondary'}
              onPress={onRenew}
              disabled={busy || punch.remaining === punch.size}
            />
            <Button title="הסרת כרטיסייה" variant="ghost" onPress={onRemove} disabled={busy} />
          </View>
        </View>
      ) : (
        <View style={styles.open}>
          <Field
            label="מספר מפגשים"
            value={shown}
            onChangeText={(value) => {
              setDraft(value);
              setSizeError(null);
            }}
            keyboardType="number-pad"
            inputMode="numeric"
            hint={packageHint}
            error={sizeError ?? undefined}
          />
          <View style={ui.row}>
            <Button title="פתיחת כרטיסייה" onPress={open} disabled={busy} busy={busy} />
          </View>
        </View>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  open: { gap: space.sm },
  line: { ...type.label, fontWeight: fonts.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  hint: { ...type.small, color: colors.warning },
});
