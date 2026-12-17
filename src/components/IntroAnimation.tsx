import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dimensions, Image, Pressable, StyleSheet } from 'react-native';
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

import { introDurationMs, introMotion, shouldPlayIntro } from '@/lib/intro';

import { colors } from './theme';

const leftHand = require('@/assets/brand/intro/left.png');
const rightHand = require('@/assets/brand/intro/right.png');
const sparks = require('@/assets/brand/intro/sparks.png');

// Off-screen on the first paint. The same number on the server and the client.
const TRAVEL_BEFORE_LAYOUT = 640;

const sparkSpring = { damping: 12, stiffness: 240, mass: 0.55 };

void SplashScreen.preventAutoHideAsync();

// Survives navigation inside one JS run. A reload or a cold start clears it.
let playedThisRun = false;

type Phase = 'hold' | 'run' | 'skip' | 'off';

export function IntroAnimation() {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>('hold');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const travel = useSharedValue(TRAVEL_BEFORE_LAYOUT);
  const slide = useSharedValue(0);
  const spark = useSharedValue(0);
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
    if (phase === 'skip') {
      cancelAnimation(slide);
      cancelAnimation(spark);
      cancelAnimation(exit);
      exit.value = withTiming(1, { duration: introMotion.skipMs, easing: Easing.out(Easing.quad) }, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(setPhase, 'off');
      });
      return () => clearTimers();
    }
    const width = Dimensions.get('window').width;
    travel.value = Math.max(width * 0.55, 1);
    slide.value = 0;
    spark.value = 0;
    exit.value = 0;
    slide.value = withTiming(1, { duration: introMotion.slideMs, easing: Easing.out(Easing.cubic) });
    timers.current.push(
      setTimeout(() => {
        spark.value = withSpring(1, sparkSpring);
      }, introMotion.sparkAtMs),
    );
    timers.current.push(
      setTimeout(() => {
        exit.value = withTiming(1, { duration: introMotion.exitMs, easing: Easing.in(Easing.cubic) }, (finished) => {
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
  }, [phase, exit, slide, spark, travel]);

  const bgStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.value }));
  const leftStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -travel.value * (1 - slide.value) }],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: travel.value * (1 - slide.value) }],
  }));
  const sparkStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, spark.value)),
    transform: [{ scale: 0.84 + 0.16 * spark.value }],
  }));
  const markStyle = useAnimatedStyle(() => ({
    opacity: 1 - exit.value,
    transform: [{ scale: 1 + 0.1 * exit.value }],
  }));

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
      <Animated.View pointerEvents="none" style={[styles.mark, moving ? markStyle : null]}>
        <Animated.View
          testID="intro-left"
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, moving ? leftStyle : styles.fromLeft]}>
          <Image source={leftHand} resizeMode="stretch" accessible={false} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View
          testID="intro-right"
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, moving ? rightStyle : styles.fromRight]}>
          <Image source={rightHand} resizeMode="stretch" accessible={false} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View
          testID="intro-sparks"
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, moving ? sparkStyle : styles.sparksHidden]}>
          <Image source={sparks} resizeMode="stretch" accessible={false} style={StyleSheet.absoluteFill} />
        </Animated.View>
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
  fromLeft: { transform: [{ translateX: -TRAVEL_BEFORE_LAYOUT }] },
  fromRight: { transform: [{ translateX: TRAVEL_BEFORE_LAYOUT }] },
  sparksHidden: { opacity: 0 },
});
