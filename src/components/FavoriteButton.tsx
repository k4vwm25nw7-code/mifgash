import { Icon } from '@/components/Icon';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { useFavoriteToggle } from './useFavoriteToggle';
import { colors, fonts, radius, shadow, space, type } from './theme';

type Props = {
  tutorId: string;
  // `surface` on a white card, `brand` on the gradient hero.
  tone?: 'surface' | 'brand';
  style?: StyleProp<ViewStyle>;
};

// Heart toggle for saving a tutor. The fill eases in and out (no overshoot);
// a failed save rolls back and shows a short message under the button.
export function FavoriteButton({ tutorId, tone = 'surface', style }: Props) {
  const { visible, saved, busy, error, onPress, filledStyle: filled, outlineStyle: outline } =
    useFavoriteToggle(tutorId);

  if (!visible) return null;

  const brand = tone === 'brand';

  return (
    <View style={style}>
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
        style={({ pressed }) => [styles.hit, pressed && styles.pressed]}>
        <View style={[styles.disc, brand ? styles.discBrand : styles.discSurface]}>
          <Animated.View style={[styles.icon, outline]}>
            <Icon name="heart-outline" size={ICON} color={brand ? colors.onPrimary : colors.muted} />
          </Animated.View>
          <Animated.View style={[styles.icon, filled]}>
            <Icon name="heart" size={ICON} color={brand ? colors.onPrimary : colors.primary} />
          </Animated.View>
        </View>
      </Pressable>
      {error ? (
        <View role="alert" style={styles.toast}>
          <Text style={styles.toastText}>העדכון נכשל, נסו שוב</Text>
        </View>
      ) : null}
    </View>
  );
}

const ICON = 20;
const DISC = 36;

const styles = StyleSheet.create({
  hit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  disc: { width: DISC, height: DISC, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  discSurface: { backgroundColor: colors.background },
  discBrand: {
    width: 44,
    height: 44,
    backgroundColor: colors.onBrandFill,
    borderWidth: 1,
    borderColor: colors.onBrandBorder,
  },
  icon: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  toast: {
    position: 'absolute',
    top: 44 + space.xs,
    end: 0,
    minWidth: 168,
    paddingHorizontal: space.md,
    paddingVertical: space.sm - 2,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
    boxShadow: shadow.lifted,
    zIndex: 1,
  },
  toastText: { ...type.caption, fontWeight: fonts.medium, color: colors.onPrimary, textAlign: 'center' },
});
