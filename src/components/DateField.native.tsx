import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { isoToDisplay, maskDateInput, maskedToValue } from '@/lib/dateInput';

import { colors, radius, space, type } from './theme';

export type DateFieldProps = {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  error?: string;
};

export function DateField({ label, value, onChange, error }: DateFieldProps) {
  const [display, setDisplay] = useState(() => isoToDisplay(value));
  const [focused, setFocused] = useState(false);
  const [syncedValue, setSyncedValue] = useState(value);
  if (value !== syncedValue) {
    setSyncedValue(value);
    setDisplay(isoToDisplay(value));
  }

  function handleChangeText(raw: string) {
    const masked = maskDateInput(raw);
    const next = maskedToValue(masked);
    setDisplay(masked);
    // Mark our own change (ISO day, '' or the invalid marker) as synced, so the parent echoing it back
    // does not rewrite what is being typed.
    setSyncedValue(next);
    onChange(next);
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholder="DD/MM/YYYY"
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        aria-invalid={!!error}
        value={display}
        onChangeText={handleChangeText}
        keyboardType="number-pad"
        style={[styles.input, focused && styles.focused, error ? styles.invalid : null]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs + 2 },
  label: { ...type.label, color: colors.text },
  input: {
    ...type.body,
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    color: colors.text,
    backgroundColor: colors.surface,
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  focused: {
    borderColor: colors.primary,
    backgroundColor: colors.background,
  },
  invalid: { borderColor: colors.danger },
  error: { ...type.caption, fontSize: 13, color: colors.danger },
});