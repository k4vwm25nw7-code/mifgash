import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useFavorites } from '@/lib/favoritesContext';

import { crossfade, quick } from './motion';
import { haptic } from './PressableScale';
import { colors, fonts, radius, shadow, space, type } from './theme';

const ERROR_MS = 2800;

type Props = {
  tutorId: string;
  // `surface` on a white card, `brand` on the gradient hero.
  tone?: 'surface' | 'brand';
  style?: StyleProp<ViewStyle>;
};

// Heart toggle for saving a tutor. The fill eases in and out (no overshoot);
// a failed save rolls back and shows a short message under the button.
export function FavoriteButton({ tutorId, tone = 'surface', style }: Props) {
  const { canFavorite, isFavorite, toggle, ready, idsLoadFailed, reload, signedIn } = useFavorites();
  const saved = isFavorite(tutorId);
  const [error, setError] = useState(false);
  const reduce = useReducedMotion();
  const progress = useSharedValue(saved ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(saved ? 1 : 0, reduce ? crossfade : quick);
  }, [saved, reduce, progress]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(false), ERROR_MS);
    return () => clearTimeout(timer);
  }, [error]);

  const filled = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: reduce ? 1 : 0.75 + 0.25 * progress.value }],
  }));
  const outline = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));

  if (!canFavorite(tutorId)) return null;

  const brand = tone === 'brand';
  const busy = signedIn && !ready && !idsLoadFailed;

  async function onPress() {
    if (!signedIn) {
      router.push('/profile');
      return;
    }
    if (idsLoadFailed) {
      haptic();
      await reload();
      return;
    }
    if (busy) return;
    haptic();
    setError(false);
    if (!(await toggle(tutorId))) setError(true);
  }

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
            <Ionicons name="heart-outline" size={ICON} color={brand ? colors.onPrimary : colors.muted} />
          </Animated.View>
          <Animated.View style={[styles.icon, filled]}>
            <Ionicons name="heart" size={ICON} color={brand ? colors.onPrimary : colors.primary} />
          </Animated.View>
        </View>
      </Pressable>
      {error ? (
        <View role="alert" style={styles.toast}>
          <Text style={styles.toastText}>השמירה נכשלה, נסו שוב</Text>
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
