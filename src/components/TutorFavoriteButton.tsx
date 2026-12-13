import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { useFavoriteToggle } from '@/components/useFavoriteToggle';
import { colors, fonts, radius, space, type } from '@/components/theme';

type HeartPairProps = {
  size: number;
  outlineColor: string;
  filledColor: string;
  outlineStyle: ReturnType<typeof useFavoriteToggle>['outlineStyle'];
  filledStyle: ReturnType<typeof useFavoriteToggle>['filledStyle'];
};

function HeartPair({ size, outlineColor, filledColor, outlineStyle, filledStyle }: HeartPairProps) {
  return (
    <View style={[styles.heartSlot, { width: size, height: size }]}>
      <Animated.View style={[styles.heartLayer, outlineStyle]}>
        <Icon name="heart-outline" size={size} color={outlineColor} />
      </Animated.View>
      <Animated.View style={[styles.heartLayer, filledStyle]}>
        <Icon name="heart" size={size} color={filledColor} />
      </Animated.View>
    </View>
  );
}

// Full-width favorites action at the bottom of the tutor profile (matches contact buttons).
export function TutorFavoriteButton({ tutorId }: { tutorId: string }) {
  const { visible, saved, busy, error, onPress, filledStyle, outlineStyle } = useFavoriteToggle(tutorId);
  const [hovered, setHovered] = useState(false);
  if (!visible) return null;

  const label = saved ? 'במועדפים' : 'הוספה למועדפים';

  return (
    <View style={styles.wrap} testID="tutor-favorite-button">
      <Pressable
        role="button"
        aria-pressed={saved}
        aria-label={saved ? 'הסרה ממועדפים' : 'שמירה במועדפים'}
        aria-disabled={busy}
        onPress={(e) => {
          e?.preventDefault?.();
          e?.stopPropagation?.();
          void onPress();
        }}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={({ pressed }) => [
          styles.button,
          hovered && styles.buttonHover,
          saved && styles.buttonSaved,
          pressed && styles.pressed,
        ]}>
        <View style={styles.row}>
          <HeartPair
            size={22}
            outlineColor={saved ? colors.primary : colors.muted}
            filledColor={colors.primary}
            outlineStyle={outlineStyle}
            filledStyle={filledStyle}
          />
          <Text style={[styles.label, saved && styles.labelSaved]}>{label}</Text>
        </View>
      </Pressable>
      {error ? (
        <Text role="alert" style={styles.error}>
          העדכון נכשל, נסו שוב
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heartSlot: { position: 'relative' },
  heartLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  wrap: { width: '100%', gap: space.xs },
  button: {
    alignSelf: 'stretch',
    minHeight: 48,
    paddingHorizontal: space.xl - 4,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonHover: { backgroundColor: colors.surface },
  buttonSaved: { backgroundColor: colors.primaryTint, borderColor: colors.primaryTintHover },
  pressed: { opacity: 0.88 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, alignSelf: 'stretch' },
  label: { ...type.body, fontWeight: fonts.bold, color: colors.text },
  labelSaved: { color: colors.primary },
  error: { ...type.caption, color: colors.danger, textAlign: 'center' },
});