import { Icon, type IconName } from '@/components/Icon';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useAuth } from '@/lib/auth';
import { tabItems, type TabLink } from '@/lib/nav';

import { Glass } from './Glass';
import { crossfade, quick } from './motion';
import { haptic } from './PressableScale';
import { Skeleton, useShimmer } from './Skeleton';
import { colors, fonts, radius, shadow, space, type } from './theme';

const ICON = 22;
const PILL_WIDTH = 56;
const PILL_HEIGHT = 30;

// Native keyboards cover the bar's place; it steps aside while one is open.
function useKeyboardOpen(enabled: boolean) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [enabled]);
  return enabled && open;
}

// One tab: the active one gets a tinted pill behind a filled icon, a primary
// label and a small accent dot. The change eases in briefly, no overshoot.
function Tab({ item, active, onPress }: { item: TabLink; active: boolean; onPress: () => void }) {
  const reduce = useReducedMotion();
  const progress = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    progress.value = withTiming(active ? 1 : 0, reduce ? crossfade : quick);
  }, [active, reduce, progress]);
  const pill = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scaleX: reduce ? 1 : 0.6 + 0.4 * progress.value }],
  }));
  const filled = useAnimatedStyle(() => ({ opacity: progress.value }));
  const outline = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));
  const label = useAnimatedStyle(() => ({
    color: interpolateColor(progress.value, [0, 1], [colors.muted, colors.primary]),
  }));
  const dot = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: reduce ? 1 : progress.value }],
  }));
  return (
    <Pressable
      role="tab"
      aria-selected={active}
      aria-label={item.label}
      onPress={onPress}
      style={({ pressed }) => [styles.cell, pressed && styles.pressed]}>
      <View style={styles.iconWrap}>
        <Animated.View style={[styles.pill, pill]} />
        <Animated.View style={[styles.icon, outline]}>
          <Icon name={`${item.icon}-outline` as IconName} size={ICON} color={colors.muted} />
        </Animated.View>
        <Animated.View style={[styles.icon, filled]}>
          <Icon name={item.icon} size={ICON} color={colors.primary} />
        </Animated.View>
      </View>
      <Animated.Text numberOfLines={1} style={[styles.label, active && styles.labelActive, label]}>
        {item.label}
      </Animated.Text>
      <Animated.View style={[styles.dot, dot]} />
    </Pressable>
  );
}

// A cell whose destination waits for the role.
function TabSkeleton({ shimmer }: { shimmer: ReturnType<typeof useShimmer> }) {
  return (
    <View style={styles.cell} aria-hidden>
      <View style={styles.iconWrap}>
        <Skeleton shimmer={shimmer} style={styles.skeletonIcon} />
      </View>
      <Skeleton shimmer={shimmer} style={styles.skeletonLabel} />
      <View style={styles.dot} />
    </View>
  );
}

// The app's bottom tab bar, built from tabItems() for the current viewer.
// Row order follows the layout direction, so the first tab is on the right.
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { session, loading, role, roleLoading } = useAuth();
  const focused = state.routes[state.index];
  const hideOnKeyboard = descriptors[focused.key]?.options.tabBarHideOnKeyboard ?? false;
  const keyboardOpen = useKeyboardOpen(hideOnKeyboard);
  // While the session is restored the role is unknown as well.
  const items = tabItems({ signedIn: !!session, role, roleLoading: loading || roleLoading });
  const busy = items.some((item) => 'skeleton' in item);
  const shimmer = useShimmer(busy);

  if (keyboardOpen) return null;

  const go = (name: string) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    haptic();
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (route.key !== focused.key && !event.defaultPrevented) navigateToTab(route.key);
  };

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
      <Glass tone="light" style={StyleSheet.absoluteFill} />
      <View role="tablist" aria-label="ניווט ראשי" aria-busy={busy} style={styles.row}>
        {items.map((item) =>
          'skeleton' in item ? (
            <TabSkeleton key={item.key} shimmer={shimmer} />
          ) : (
            <Tab key={item.key} item={item} active={item.name === focused.name} onPress={() => go(item.name)} />
          ),
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { boxShadow: shadow.float },
  row: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: space.sm,
    paddingTop: space.sm,
    paddingBottom: space.xs,
  },
  cell: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  pressed: { opacity: 0.72 },
  iconWrap: { width: PILL_WIDTH, height: PILL_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  pill: { ...StyleSheet.absoluteFill, borderRadius: radius.pill, backgroundColor: colors.primaryTint },
  icon: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  label: { ...type.caption, color: colors.muted, textAlign: 'center' },
  labelActive: { fontWeight: fonts.medium },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.accent },
  skeletonIcon: { width: PILL_HEIGHT, height: PILL_HEIGHT, borderRadius: radius.pill },
  skeletonLabel: { width: 40, height: 10, marginVertical: 3, borderRadius: radius.sm },
});
