import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useLayoutEffect, useState } from 'react';
import { Image, type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { INTRO_LAYER_BOXES, INTRO_LOGO_SIZE, introDurationMs, introMotion, introPose, shouldPlayIntro } from '@/lib/intro';

import { colors } from './theme';

const leftHand = require('@/assets/brand/intro/hand-left.png');
const rightHand = require('@/assets/brand/intro/hand-right.png');
const sparkImages = [
  require('@/assets/brand/intro/spark-1.png'),
  require('@/assets/brand/intro/spark-2.png'),
  require('@/assets/brand/intro/spark-3.png'),
];

// Each layer at its place in the logo, as a share of the mark.
const share = (px: number) => `${(px / INTRO_LOGO_SIZE) * 100}%` as const;
const place = (box: { x: number; y: number; w: number; h: number }) => ({
  left: share(box.x),
  top: share(box.y),
  width: share(box.w),
  height: share(box.h),
});
const leftPlace = place(INTRO_LAYER_BOXES.left);
const rightPlace = place(INTRO_LAYER_BOXES.right);
const sparkPlaces = INTRO_LAYER_BOXES.sparks.map(place);

void SplashScreen.preventAutoHideAsync();

// Survives navigation inside one JS run. A reload or a cold start clears it.
let playedThisRun = false;

type Phase = 'hold' | 'run' | 'skip' | 'off';

export function IntroAnimation() {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>('hold');
  // One clock in milliseconds drives the whole motion (introPose).
  const clock = useSharedValue(0);
  const skip = useSharedValue(0);
  // Mark size in points; the layers stay hidden until it is known.
  const size = useSharedValue(0);
  const moving = phase === 'run' || phase === 'skip';

  useLayoutEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  useEffect(() => {
    const arm = setTimeout(() => {
      const play = shouldPlayIntro(reduce, playedThisRun);
      playedThisRun = true;
      setPhase((current) => {
        if (current !== 'hold') return current;
        return play ? 'run' : 'off';
      });
    }, 0);
    return () => clearTimeout(arm);
  }, [reduce]);

  useEffect(() => {
    if (phase === 'hold' || phase === 'off') return;
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(setPhase, 'off');
    };
    if (phase === 'skip') {
      cancelAnimation(clock);
      skip.value = withTiming(1, { duration: introMotion.skipMs, easing: Easing.out(Easing.quad) }, done);
      return;
    }
    clock.value = 0;
    skip.value = 0;
    clock.value = withTiming(introDurationMs, { duration: introDurationMs, easing: Easing.linear }, done);
    const safety = setTimeout(() => setPhase('off'), introDurationMs + 800);
    return () => clearTimeout(safety);
  }, [phase, clock, skip]);

  const onMarkLayout = (e: LayoutChangeEvent) => {
    size.value = e.nativeEvent.layout.width;
  };

  const bgStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.max(introPose(clock.value).exit, skip.value),
  }));
  const leftStyle = useAnimatedStyle(() => {
    const pose = introPose(clock.value);
    return {
      opacity: size.value > 0 ? 1 : 0,
      transform: [{ translateX: pose.leftX * size.value }, { translateY: pose.shakeY * size.value }],
    };
  });
  const rightStyle = useAnimatedStyle(() => {
    const pose = introPose(clock.value);
    return {
      opacity: size.value > 0 ? 1 : 0,
      transform: [{ translateX: pose.rightX * size.value }, { translateY: pose.shakeY * size.value }],
    };
  });
  // Each style reads the shared values itself, so it updates on web as well.
  const sparkStyle = (t: number, markSize: number, k: number) => {
    'worklet';
    const pose = introPose(t);
    const spark = pose.sparks[k];
    return {
      opacity: markSize > 0 ? spark.opacity : 0,
      transform: [{ translateY: pose.shakeY * markSize }, { scale: spark.scale }],
    };
  };
  const spark1Style = useAnimatedStyle(() => sparkStyle(clock.value, size.value, 0));
  const spark2Style = useAnimatedStyle(() => sparkStyle(clock.value, size.value, 1));
  const spark3Style = useAnimatedStyle(() => sparkStyle(clock.value, size.value, 2));
  const sparkStyles = [spark1Style, spark2Style, spark3Style];

  if (phase === 'off') return null;

  return (
    <Animated.View
      testID="intro-animation"
      accessibilityViewIsModal
      style={[styles.overlay, moving ? bgStyle : null]}>
      <Pressable
        testID="intro-skip"
        accessibilityRole="button"
        accessibilityLabel="דילוג על הפתיח"
        onPress={() => setPhase('skip')}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" onLayout={onMarkLayout} style={styles.mark}>
        <Animated.View testID="intro-left" style={[styles.layer, leftPlace, moving ? leftStyle : styles.hidden]}>
          <Image source={leftHand} resizeMode="stretch" accessible={false} style={styles.fill} />
        </Animated.View>
        <Animated.View testID="intro-right" style={[styles.layer, rightPlace, moving ? rightStyle : styles.hidden]}>
          <Image source={rightHand} resizeMode="stretch" accessible={false} style={styles.fill} />
        </Animated.View>
        {sparkImages.map((source, k) => (
          <Animated.View
            key={k}
            testID={`intro-spark-${k + 1}`}
            style={[styles.layer, sparkPlaces[k], moving ? sparkStyles[k] : styles.hidden]}>
            <Image source={source} resizeMode="stretch" accessible={false} style={styles.fill} />
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 60,
    direction: 'ltr',
    backgroundColor: colors.logoPlate,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Full width on a phone, so the arms run to the screen's edges. The hands
  // slide in from the mark's sides and are clipped there.
  mark: { width: '100%', maxWidth: 560, aspectRatio: 1, overflow: 'hidden' },
  layer: { position: 'absolute' },
  // Web sizes an Image to its file unless width and height are given.
  fill: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  hidden: { opacity: 0 },
});
