import { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType, type LayoutChangeEvent } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

// Decorative animated background for the light sheet under the home hero.
// Pre-rendered transparent WebP tiles (works on web, iOS and Android; no SVG library),
// repeated in a grid and moved with transforms, so the loop is seamless and cheap.
// Hidden from assistive tech, ignores touches, and stays still with reduce motion.
const SHEET_RADIUS = 28;

type Axis = -1 | 0 | 1;
type Layer = {
  source: ImageSourcePropType;
  tileW: number;
  tileH: number;
  // Moves by exactly one tile per loop (so it repeats seamlessly): direction and seconds per loop.
  drift?: { x: Axis; y: Axis; seconds: number };
  // Gentle back and forth sway in points.
  bob?: { x?: number; y?: number; seconds: number };
  // Slow breathing of the whole layer's opacity (1 down to `min`).
  pulse?: { min: number; seconds: number };
};

const w1 = require('@/assets/images/bg/w1.webp');

const LAYERS: Layer[] = [
  { source: w1, tileW: 720, tileH: 720, drift: { x: 1, y: 1, seconds: 120 } },
];

function TileLayer({ layer, width, height }: { layer: Layer; width: number; height: number }) {
  const reduce = useReducedMotion();
  const { source, tileW, tileH, drift, bob, pulse } = layer;
  const loop = useSharedValue(0);
  const sway = useSharedValue(0.5);
  const breath = useSharedValue(1);
  useEffect(() => {
    if (reduce) {
      loop.value = 0;
      sway.value = 0.5;
      breath.value = 1;
      return;
    }
    if (drift) loop.value = withRepeat(withTiming(1, { duration: drift.seconds * 1000, easing: Easing.linear }), -1, false);
    if (bob) {
      sway.value = 0;
      sway.value = withRepeat(withTiming(1, { duration: bob.seconds * 1000, easing: Easing.inOut(Easing.sin) }), -1, true);
    }
    if (pulse) {
      breath.value = withRepeat(withTiming(0, { duration: pulse.seconds * 1000, easing: Easing.inOut(Easing.sin) }), -1, true);
    }
    return () => {
      cancelAnimation(loop);
      cancelAnimation(sway);
      cancelAnimation(breath);
    };
  }, [reduce, drift, bob, pulse, loop, sway, breath]);

  const moving = useAnimatedStyle(() => ({
    opacity: pulse ? interpolate(breath.value, [0, 1], [pulse.min, 1]) : 1,
    transform: [
      { translateX: (drift ? drift.x * loop.value * tileW : 0) + (bob?.x ? interpolate(sway.value, [0, 1], [-bob.x, bob.x]) : 0) },
      { translateY: (drift ? drift.y * loop.value * tileH : 0) + (bob?.y ? interpolate(sway.value, [0, 1], [-bob.y, bob.y]) : 0) },
    ],
  }));

  // Extra tiles only on the sides the layer can move toward, so the grid always covers the sheet.
  const before = (axis: 'x' | 'y') => ((drift?.[axis] ?? 0) > 0 || (axis === 'x' ? bob?.x : bob?.y) ? 1 : 0);
  const after = (axis: 'x' | 'y') => ((drift?.[axis] ?? 0) < 0 || (axis === 'x' ? bob?.x : bob?.y) ? 1 : 0);
  const cols = before('x') + Math.ceil(width / tileW) + after('x');
  const rows = before('y') + Math.ceil(height / tileH) + after('y');
  const tiles = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      tiles.push(
        <Image
          key={r * cols + c}
          source={source}
          resizeMode="stretch"
          accessibilityIgnoresInvertColors
          style={{ position: 'absolute', left: (c - before('x')) * tileW, top: (r - before('y')) * tileH, width: tileW, height: tileH }}
        />,
      );
    }
  }
  return <Animated.View style={[styles.group, { width, height }, moving]}>{tiles}</Animated.View>;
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
      {size.width > 0 ? LAYERS.map((layer, i) => <TileLayer key={i} layer={layer} width={size.width} height={size.height} />) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
  },
  group: { position: 'absolute', left: 0, top: 0 },
});
