import { StyleSheet, Text, View } from 'react-native';

import { GENDER_LABELS, TUTOR_GENDERS, type TutorGender } from '@/lib/domain';

import { Segmented } from './Segmented';
import { colors, space, type } from './theme';

const LABEL = 'מגדר (לא חובה)';
const OPTIONS = [
  { value: 'none' as const, label: 'לא לציין' },
  ...TUTOR_GENDERS.map((g) => ({ value: g, label: GENDER_LABELS[g] })),
];

// The pro's optional gender on the profile forms; clients may filter by it.
export function GenderChoice({
  value,
  onChange,
}: {
  value: TutorGender | null;
  onChange: (v: TutorGender | null) => void;
}) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{LABEL}</Text>
      <Segmented label={LABEL} options={OPTIONS} value={value ?? 'none'} onChange={(v) => onChange(v === 'none' ? null : v)} />
      <Text style={styles.hint}>לקוחות יכולים לסנן לפי זה בחיפוש.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  label: { ...type.label, color: colors.text },
  hint: { ...type.caption, color: colors.muted },
});
