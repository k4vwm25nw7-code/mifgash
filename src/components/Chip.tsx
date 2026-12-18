import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MIN_TOUCH } from '@/lib/a11y';

import { PressableScale } from './PressableScale';
import { slop, TouchSlop } from './TouchSlop';
import { colors, fonts, radius, space, type, ui } from './theme';

type Kind = 'checkbox' | 'radio';

type Props = { label: string; selected: boolean; onPress: () => void; kind?: Kind };

// One choice in a set. `radio` is a single choice; the default is a toggle.
export function Chip({ label, selected, onPress, kind = 'checkbox' }: Props) {
  return (
    <PressableScale
      accessibilityRole={kind}
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      hitSlop={slop(4)}
      style={[styles.chip, selected && styles.selected]}>
      <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
      <TouchSlop v={4} />
    </PressableScale>
  );
}

// A single-choice row. The visible caption stays outside; this names the group.
export function ChoiceRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={ui.row}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: MIN_TOUCH - 8,
    minWidth: MIN_TOUCH,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexGrow: 0,
    flexShrink: 0,
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  label: { ...type.small, color: colors.text, textAlign: 'center' },
  selectedLabel: { color: colors.onPrimary, fontWeight: fonts.medium },
});
