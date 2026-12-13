import { StyleSheet, Text, View } from 'react-native';

import { SORT_LABELS, type TutorSort } from '@/lib/domain';

import { BottomSheet } from './LazySheet';
import { PressableScale } from './PressableScale';
import { colors, fonts, radius, space, type } from './theme';

const ORDER: TutorSort[] = [
  'recommended',
  'price_asc',
  'price_desc',
  'rating',
  'popular',
  'nearest',
  'earliest',
];

type Props = {
  open: boolean;
  onClose: () => void;
  value: TutorSort;
  onChange: (sort: TutorSort) => void;
  localitySelected: boolean;
};

// Search sort options; "הכי קרוב" appears only when a locality is chosen.
export function SortSheet({ open, onClose, value, onChange, localitySelected }: Props) {
  const options = localitySelected ? ORDER : ORDER.filter((o) => o !== 'nearest');

  return (
    <BottomSheet open={open} onClose={onClose} title="מיון">
      <View accessibilityRole="radiogroup" accessibilityLabel="מיון תוצאות" style={styles.list}>
        {options.map((key) => {
          const selected = value === key;
          return (
            <PressableScale
              key={key}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={SORT_LABELS[key]}
              onPress={() => {
                onChange(key);
                onClose();
              }}
              style={[styles.row, selected && styles.rowSelected]}>
              <Text style={[styles.label, selected && styles.labelSelected]}>{SORT_LABELS[key]}</Text>
              <View style={[styles.dot, selected && styles.dotSelected]} />
            </PressableScale>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  row: {
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowSelected: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  label: { ...type.body, fontWeight: fonts.medium, color: colors.text },
  labelSelected: { color: colors.primary, fontWeight: fonts.bold },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.border,
  },
  dotSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
});