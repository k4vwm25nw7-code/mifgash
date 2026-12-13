import { createElement, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { INVALID_DATE_INPUT, webDateValue } from '@/lib/dateInput';

import { colors, fonts, radius, space, type } from './theme';

export type DateFieldProps = {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  error?: string;
};

export function DateField({ label, value, onChange, min, error }: DateFieldProps) {
  const [focused, setFocused] = useState(false);

  const inputStyle = StyleSheet.flatten([
    styles.input,
    focused && styles.focused,
    error ? styles.invalid : null,
  ]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View>
        {createElement('input', {
          type: 'date',
          // The marker is ours; writing it back would make the browser clear a partly typed date.
          value: value === INVALID_DATE_INPUT ? '' : value,
          min: min && min !== INVALID_DATE_INPUT ? min : undefined,
          dir: 'ltr',
          'aria-label': label,
          'aria-invalid': !!error,
          style: inputStyle,
          onChange: (e: { target: { value: string; validity?: { badInput?: boolean } } }) =>
            onChange(webDateValue(e.target.value, e.target.validity?.badInput)),
          onFocus: () => setFocused(true),
          onBlur: () => setFocused(false),
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs + 2 },
  label: { ...type.label, color: colors.text },
  input: {
    ...type.body,
    // A raw DOM input: a unitless lineHeight would be a multiplier (24x the font size).
    lineHeight: '24px' as unknown as number,
    boxSizing: 'border-box',
    width: '100%',
    minHeight: 48,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radius.md,
    // A raw DOM input: paddingHorizontal is RN-only and would be dropped.
    paddingLeft: space.md,
    paddingRight: space.md,
    paddingVertical: space.sm,
    color: colors.text,
    backgroundColor: colors.surface,
    fontFamily: fonts.family,
    textAlign: 'left',
    direction: 'ltr',
  },
  focused: {
    borderColor: colors.primary,
    backgroundColor: colors.background,
    boxShadow: `0 0 0 3px ${colors.primaryTint}`,
    outlineWidth: 0,
  },
  invalid: { borderColor: colors.danger },
  error: { ...type.caption, fontSize: 13, color: colors.danger },
});