import { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { radius } from './theme';

// Decorative background for the light sheet under the home hero: a pre-rendered tile of
// faint topographic contour lines (assets/images/bg/w1.webp, made by scripts/make-bg-tile.mjs).
// The tile repeats in a grid and drifts diagonally by exactly one tile per loop, so the motion
// is seamless. Hidden from assistive tech, ignores touches, and stays still with reduce motion.
const tile = require('@/assets/images/bg/w1.webp');
const TILE = 720;
const LOOP_MS = 120000;

function TileGrid({ width, height }: { width: number; height: number }) {
  const reduce = useReducedMotion();
  const loop = useSharedValue(0);
  useEffect(() => {
    if (reduce) {
      loop.value = 0;
      return;
    }
    loop.value = withRepeat(withTiming(1, { duration: LOOP_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(loop);
  }, [reduce, loop]);
  const drift = useAnimatedStyle(() => ({
    transform: [{ translateX: loop.value * TILE }, { translateY: loop.value * TILE }],
  }));

  // One extra row and column before the origin, since the grid moves toward the bottom right.
  const cols = Math.ceil(width / TILE) + 1;
  const rows = Math.ceil(height / TILE) + 1;
  const tiles = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      tiles.push(
        <Image
          key={r * cols + c}
          source={tile}
          resizeMode="stretch"
          accessibilityIgnoresInvertColors
          style={{ position: 'absolute', left: (c - 1) * TILE, top: (r - 1) * TILE, width: TILE, height: TILE }}
        />,
      );
    }
  }
  return <Animated.View style={[styles.grid, { width, height }, drift]}>{tiles}</Animated.View>;
}

export function AmbientBackground() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const onLayout = (e: LayoutChangeEvent) => setSize(e.nativeEvent.layout);
  return (
    <View
      pointerEvents="none"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={onLayout}
      style={styles.clip}>
      {size.width > 0 ? <TileGrid width={size.width} height={size.height} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  grid: { position: 'absolute', left: 0, top: 0 },
});
