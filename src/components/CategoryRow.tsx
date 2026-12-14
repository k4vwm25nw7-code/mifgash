import { ScrollView, StyleSheet, Text } from 'react-native';

import { DOMAIN_KEYS, DOMAINS, type Domain } from '@/lib/domain';

import { DOMAIN_ICONS } from './FilterSheet';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { colors, fonts, radius, space, type } from './theme';

// The home screen's category row: "הכול" plus one pill per domain.
export function CategoryRow({ value, onChange }: { value: Domain | undefined; onChange: (d: Domain | undefined) => void }) {
  const options: { key: Domain | undefined; label: string }[] = [
    { key: undefined, label: 'הכול' },
    ...DOMAIN_KEYS.map((d) => ({ key: d, label: DOMAINS[d] })),
  ];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel="קטגוריה"
      contentContainerStyle={styles.row}>
      {options.map(({ key, label }) => {
        const selected = value === key;
        return (
          <PressableScale
            key={label}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            accessibilityLabel={label}
            onPress={() => {
              if (!selected) onChange(key);
            }}
            style={[styles.pill, selected && styles.pillSelected]}>
            {key ? <Icon name={DOMAIN_ICONS[key]} size={18} color={selected ? colors.onPrimary : colors.primary} /> : null}
            <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.lg },
  pill: {
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
  },
  pillSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  label: { ...type.small, fontWeight: fonts.medium, color: colors.text },
  labelSelected: { color: colors.onPrimary },
});
