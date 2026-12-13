import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { useFavoriteToggle } from '@/components/useFavoriteToggle';
import { colors, fonts, radius, shadow, space, type } from '@/components/theme';

function FavoriteErrorToast() {
  return (
    <View role="alert" style={styles.toast}>
      <Text style={styles.toastText}>העדכון נכשל, נסו שוב</Text>
    </View>
  );
}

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

function useFavoriteAction(tutorId: string) {
  const { visible, saved, busy, error, onPress, filledStyle, outlineStyle } = useFavoriteToggle(tutorId);
  const [hovered, setHovered] = useState(false);
  return { visible, saved, busy, error, onPress, filledStyle, outlineStyle, hovered, setHovered };
}

// favopt=1: prominent pill at the top of the profile body, under the hero summary.
export function FavoriteHeroPill({ tutorId, style }: { tutorId: string; style?: StyleProp<ViewStyle> }) {
  const { visible, saved, busy, error, onPress, filledStyle, outlineStyle, hovered, setHovered } =
    useFavoriteAction(tutorId);
  if (!visible) return null;

  const label = saved ? 'במועדפים' : 'הוספה למועדפים';

  return (
    <View style={[styles.pillWrap, style]}>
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
          styles.pill,
          saved && styles.pillSaved,
          (pressed || hovered) && styles.pillPressed,
        ]}>
        <HeartPair
          size={20}
          outlineColor={saved ? colors.primary : colors.muted}
          filledColor={colors.primary}
          outlineStyle={outlineStyle}
          filledStyle={filledStyle}
        />
        <Text style={styles.pillLabel}>{label}</Text>
        {saved ? <Icon name="checkmark" size={18} color={colors.primary} /> : null}
      </Pressable>
      {error ? <FavoriteErrorToast /> : null}
    </View>
  );
}

// favopt=2: full-width row matching contact action buttons.
export function FavoriteContactButton({ tutorId }: { tutorId: string }) {
  const { visible, saved, busy, error, onPress, filledStyle, outlineStyle } = useFavoriteAction(tutorId);
  const [hovered, setHovered] = useState(false);
  if (!visible) return null;

  const label = saved ? 'במועדפים' : 'הוספה למועדפים';

  return (
    <View style={styles.contactWrap}>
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
          styles.contactButton,
          hovered && styles.contactButtonHover,
          saved && styles.contactButtonSaved,
          pressed && styles.contactPressed,
        ]}
      >
        <View style={styles.contactRow}>
          <HeartPair
            size={22}
            outlineColor={saved ? colors.primary : colors.muted}
            filledColor={colors.primary}
            outlineStyle={outlineStyle}
            filledStyle={filledStyle}
          />
          <Text style={[styles.contactLabel, saved && styles.contactLabelSaved]}>{label}</Text>
        </View>
      </Pressable>
      {error ? (
        <Text role="alert" style={styles.contactError}>
          העדכון נכשל, נסו שוב
        </Text>
      ) : null}
    </View>
  );
}

// favopt=3: large circular badge on the avatar corner (reading-start / bottom).
export function FavoriteAvatarBadge({ tutorId }: { tutorId: string }) {
  const { visible, saved, busy, error, onPress, filledStyle, outlineStyle, hovered, setHovered } =
    useFavoriteAction(tutorId);
  if (!visible) return null;

  return (
    <View style={styles.badgeWrap} pointerEvents="box-none">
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
          styles.badge,
          (pressed || hovered) && styles.badgePressed,
        ]}>
        <HeartPair
          size={28}
          outlineColor={colors.muted}
          filledColor={colors.primary}
          outlineStyle={outlineStyle}
          filledStyle={filledStyle}
        />
      </Pressable>
      {error ? <FavoriteErrorToast /> : null}
    </View>
  );
}

const BADGE = 52;

const styles = StyleSheet.create({
  heartSlot: { position: 'relative' },
  heartLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  toast: {
    position: 'absolute',
    top: '100%',
    marginTop: space.xs,
    end: 0,
    minWidth: 168,
    paddingHorizontal: space.md,
    paddingVertical: space.sm - 2,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
    boxShadow: shadow.lifted,
    zIndex: 2,
  },
  toastText: { ...type.caption, fontWeight: fonts.medium, color: colors.onPrimary, textAlign: 'center' },
  pillWrap: { alignItems: 'center', zIndex: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.primaryTintHover,
  },
  pillSaved: {
    borderColor: colors.primary,
  },
  pillPressed: { opacity: 0.82 },
  pillLabel: { ...type.body, fontWeight: fonts.bold, color: colors.primary },
  contactWrap: { width: '100%', gap: space.xs },
  contactButton: {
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
  contactButtonHover: { backgroundColor: colors.surface },
  contactButtonSaved: { backgroundColor: colors.primaryTint, borderColor: colors.primaryTintHover },
  contactPressed: { opacity: 0.88 },
  contactRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  contactLabel: { ...type.body, fontWeight: fonts.bold, color: colors.text },
  contactLabelSaved: { color: colors.primary },
  contactError: { ...type.caption, color: colors.danger, textAlign: 'center' },
  badgeWrap: {
    position: 'absolute',
    bottom: -4,
    start: -4,
    zIndex: 2,
  },
  badge: {
    width: BADGE,
    height: BADGE,
    minWidth: 44,
    minHeight: 44,
    borderRadius: BADGE / 2,
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: shadow.lifted,
  },
  badgePressed: { opacity: 0.85, transform: [{ scale: 0.96 }] },
});