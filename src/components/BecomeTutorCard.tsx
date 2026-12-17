import { Icon } from '@/components/Icon';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space, type, ui } from './theme';

// Entry to the join wizard (/become-pro) from the profile tab (not the overflow menu).
export function BecomeTutorCard() {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="מלמדים או מאמנים? הצטרפות כבעלי מקצוע"
      onPress={() => router.push('/become-pro')}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.icon}>
        <Icon name="add-circle-outline" size={22} color={colors.primary} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>מלמדים או מאמנים?</Text>
        <Text style={styles.subtitle}>הצטרפות כבעלי מקצוע</Text>
      </View>
      <Icon name="chevron-back" size={18} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    ...ui.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
  },
  pressed: { backgroundColor: colors.surface },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, alignItems: 'flex-start' },
  title: { ...type.body, fontWeight: fonts.bold, color: colors.text },
  subtitle: { ...type.small, color: colors.muted },
});
