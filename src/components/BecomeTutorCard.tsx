import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space, type, ui } from './theme';

// Entry to /become-tutor from the profile tab (not the overflow menu).
export function BecomeTutorCard() {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="מלמד/ת? הצטרפות כמורה"
      onPress={() => router.push('/become-tutor')}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.icon}>
        <Ionicons name="school-outline" size={22} color={colors.primary} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>מלמד/ת? הצטרפות כמורה</Text>
        <Text style={styles.hint} numberOfLines={2}>
          פרופיל מורה משלך וקבלת בקשות משיעורים מתלמידים
        </Text>
      </View>
      <Ionicons name="chevron-back" size={18} color={colors.muted} />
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
  text: { flex: 1, alignItems: 'flex-start', gap: 2 },
  title: { ...type.body, fontWeight: fonts.bold, color: colors.text },
  hint: { ...type.small, color: colors.muted },
});
