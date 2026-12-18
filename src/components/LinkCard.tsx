import { StyleSheet, Text, View } from 'react-native';

import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { colors, fonts, radius, shadow, space, type } from './theme';

// A tappable row that opens a related screen: title, one line, chevron.
export function LinkCard({ title, hint, onPress }: { title: string; hint?: string; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="link" accessibilityLabel={hint ? `${title}. ${hint}` : title} onPress={onPress} style={styles.card}>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Icon name="chevron-back" size={18} color={colors.muted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    boxShadow: shadow.lifted,
  },
  text: { flex: 1, gap: 2, alignItems: 'flex-start' },
  title: { ...type.label, fontWeight: fonts.bold, color: colors.text },
  hint: { ...type.small, color: colors.muted },
});
