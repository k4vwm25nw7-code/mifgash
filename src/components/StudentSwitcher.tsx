import { StyleSheet, Text, View } from 'react-native';

import type { StudentProfile } from '@/lib/api';
import { studentDisplayName } from '@/lib/domain';

import { Chip, ChoiceRow } from './Chip';
import { colors, space, type } from './theme';

// Whose lessons: one chip per visible student profile. Nothing with one profile.
export function StudentSwitcher({
  label,
  profiles,
  selectedId,
  onSelect,
}: {
  label: string;
  profiles: StudentProfile[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (profiles.length < 2) return null;
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <ChoiceRow label={label}>
        {profiles.map((p) => (
          <Chip
            kind="radio"
            key={p.id}
            label={studentDisplayName(p.name)}
            selected={p.id === selectedId}
            onPress={() => onSelect(p.id)}
          />
        ))}
      </ChoiceRow>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  label: { ...type.label, color: colors.text },
});
