import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { INTRO_LOGO_SIZE, INTRO_SPARK_BOXES, introDurationMs, introMotion, shouldPlayIntro } from '@/lib/intro';

import { colors } from './theme';

const hands = require('@/assets/brand/intro/hands.png');
const sparkImages = [
  require('@/assets/brand/intro/spark-1.png'),
  require('@/assets/brand/intro/spark-2.png'),
  require('@/assets/brand/intro/spark-3.png'),
];

const sparkSpring = { damping: 11, stiffness: 260, mass: 0.5 };

// Each spark at its place in the logo, as a share of the mark.
const share = (px: number) => `${(px / INTRO_LOGO_SIZE) * 100}%` as const;
const sparkPlaces = INTRO_SPARK_BOXES.map((box) => ({
  left: share(box.x),
  top: share(box.y),
  width: share(box.w),
  height: share(box.h),
}));

void SplashScreen.preventAutoHideAsync();

// Survives navigation inside one JS run. A reload or a cold start clears it.
let playedThisRun = false;

type Phase = 'hold' | 'run' | 'skip' | 'off';

export function IntroAnimation() {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>('hold');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const mark = useSharedValue(0);
  const spark1 = useSharedValue(0);
  const spark2 = useSharedValue(0);
  const spark3 = useSharedValue(0);
  const exit = useSharedValue(0);
  const moving = phase === 'run' || phase === 'skip';

  const clearTimers = () => {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
  };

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
    clearTimers();
    const sparks = [spark1, spark2, spark3];
    if (phase === 'skip') {
      cancelAnimation(mark);
      for (const spark of sparks) cancelAnimation(spark);
      cancelAnimation(exit);
      exit.value = withTiming(1, { duration: introMotion.skipMs, easing: Easing.out(Easing.quad) }, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(setPhase, 'off');
      });
      return () => clearTimers();
    }
    mark.value = 0;
    for (const spark of sparks) spark.value = 0;
    exit.value = 0;
    mark.value = withTiming(1, { duration: introMotion.markMs, easing: Easing.out(Easing.cubic) });
    sparks.forEach((spark, k) => {
      timers.current.push(
        setTimeout(() => {
          spark.value = withSpring(1, sparkSpring);
        }, introMotion.sparkAtMs[k]),
      );
    });
    timers.current.push(
      setTimeout(() => {
        exit.value = withTiming(1, { duration: introMotion.exitMs, easing: Easing.in(Easing.quad) }, (finished) => {
          'worklet';
          if (finished) scheduleOnRN(setPhase, 'off');
        });
      }, introMotion.exitAtMs),
    );
    const safety = setTimeout(() => setPhase('off'), introDurationMs + 800);
    return () => {
      clearTimeout(safety);
      clearTimers();
    };
  }, [phase, exit, mark, spark1, spark2, spark3]);

  const bgStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.value }));
  // The whole logo, never cut: fades in and grows from 0.85 to its full size.
  const markStyle = useAnimatedStyle(() => ({
    opacity: mark.value,
    transform: [{ scale: introMotion.markFromScale + (1 - introMotion.markFromScale) * mark.value }],
  }));
  const popStyle = (v: number) => {
    'worklet';
    return {
      opacity: Math.min(1, Math.max(0, v * 1.6)),
      transform: [{ scale: 0.4 + 0.6 * v }],
    };
  };
  const spark1Style = useAnimatedStyle(() => popStyle(spark1.value));
  const spark2Style = useAnimatedStyle(() => popStyle(spark2.value));
  const spark3Style = useAnimatedStyle(() => popStyle(spark3.value));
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
      <Animated.View pointerEvents="none" style={[styles.mark, moving ? markStyle : styles.hidden]}>
        <Image
          testID="intro-hands"
          source={hands}
          resizeMode="stretch"
          accessible={false}
          style={styles.fill}
        />
        {sparkImages.map((source, k) => (
          <Animated.View
            key={k}
            testID={`intro-spark-${k + 1}`}
            pointerEvents="none"
            style={[styles.spark, sparkPlaces[k], moving ? sparkStyles[k] : styles.hidden]}>
            <Image source={source} resizeMode="stretch" accessible={false} style={styles.fill} />
          </Animated.View>
        ))}
      </Animated.View>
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
  mark: { width: '78%', maxWidth: 480, aspectRatio: 1 },
  // Web sizes an Image to its file unless width and height are given.
  fill: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  spark: { position: 'absolute' },
  hidden: { opacity: 0 },
});
