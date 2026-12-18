import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from 'react';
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

import {
  INTRO_LAYER_BOXES,
  INTRO_LOGO_SIZE,
  introMotion,
  introPose,
  introStart,
  introVideo,
  nextIntro,
  shouldPlayIntro,
} from '@/lib/intro';

import { IntroVideo } from './IntroVideo';
import { colors } from './theme';

// The coded logo motion, played when the video cannot play.
const hands = require('@/assets/brand/intro/hands.png');
const glow = require('@/assets/brand/intro/glow.png');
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
const handsPlace = place(INTRO_LAYER_BOXES.hands);
const sparkPlaces = INTRO_LAYER_BOXES.sparks.map(place);

void SplashScreen.preventAutoHideAsync();

// Survives navigation inside one JS run. A reload or a cold start clears it.
let playedThisRun = false;

export function Intro() {
  const reduce = useReducedMotion();
  const [{ phase, face }, send] = useReducer(nextIntro, introStart);
  const started = useRef(false);
  // One clock in milliseconds drives the logo motion (introPose).
  const clock = useSharedValue(0);
  // 0 while the plate shows, 1 once it has faded (after the video, or a tap).
  const fade = useSharedValue(0);
  // Mark size in points; the logo layers stay hidden until it is known.
  const size = useSharedValue(0);

  useLayoutEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  useEffect(() => {
    const arm = setTimeout(() => {
      const play = shouldPlayIntro(reduce, playedThisRun);
      playedThisRun = true;
      send(play ? 'play' : 'quiet');
    }, 0);
    return () => clearTimeout(arm);
  }, [reduce]);

  const onStart = useCallback(() => {
    started.current = true;
  }, []);
  const onEnd = useCallback(() => send('ended'), []);
  const onFail = useCallback(() => send('failed'), []);

  useEffect(() => {
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(send, 'done');
    };
    if (phase === 'video') {
      // No first frame in time: the logo motion instead. A stuck clip ends.
      const noStart = setTimeout(() => {
        if (!started.current) send('failed');
      }, introVideo.startTimeoutMs);
      const tooLong = setTimeout(() => send('ended'), introVideo.maxMs);
      return () => {
        clearTimeout(noStart);
        clearTimeout(tooLong);
      };
    }
    if (phase === 'logo') {
      clock.value = 0;
      // Stop on the full logo. The glow exit that follows replaces the old fade.
      clock.value = withTiming(introMotion.exitAtMs, { duration: introMotion.exitAtMs, easing: Easing.linear }, done);
      const safety = setTimeout(() => send('done'), introMotion.exitAtMs + 800);
      return () => clearTimeout(safety);
    }
    if (phase === 'exit' || phase === 'skip') {
      cancelAnimation(clock);
      const ms = phase === 'exit' ? introMotion.glowMs : introMotion.skipMs;
      const ease = phase === 'exit' ? Easing.inOut(Easing.quad) : Easing.out(Easing.quad);
      fade.value = 0;
      fade.value = withTiming(1, { duration: ms, easing: ease }, done);
      const safety = setTimeout(() => send('done'), ms + 800);
      return () => clearTimeout(safety);
    }
  }, [phase, clock, fade]);

  const onMarkLayout = (e: LayoutChangeEvent) => {
    size.value = e.nativeEvent.layout.width;
  };

  const plateStyle = useAnimatedStyle(() => {
    if (phase === 'skip') return { opacity: 1 - fade.value };
    if (phase === 'exit') {
      // Hold the plate until the glow has bloomed, then dissolve the glow into the app.
      const reveal = Math.min(1, Math.max(0, (fade.value - 0.5) / 0.5));
      return { opacity: 1 - reveal };
    }
    return { opacity: 1 - introPose(clock.value).exit };
  });
  const glowStyle = useAnimatedStyle(() => {
    const bloom = Math.min(1, fade.value / 0.48);
    return {
      opacity: phase === 'exit' ? Math.min(1, bloom * 1.3) : 0,
      transform: [{ scale: 0.16 + bloom * 0.72 }],
    };
  });
  const logoStyle = useAnimatedStyle(() => {
    const { logo } = introPose(clock.value);
    return { opacity: size.value > 0 ? logo.opacity : 0, transform: [{ scale: logo.scale }] };
  });
  // Each style reads the shared values itself, so it updates on web as well.
  const sparkStyle = (t: number, markSize: number, k: number) => {
    'worklet';
    const spark = introPose(t).sparks[k];
    return {
      opacity: markSize > 0 ? spark.opacity : 0,
      transform: [{ scale: spark.scale }],
    };
  };
  const spark1Style = useAnimatedStyle(() => sparkStyle(clock.value, size.value, 0));
  const spark2Style = useAnimatedStyle(() => sparkStyle(clock.value, size.value, 1));
  const spark3Style = useAnimatedStyle(() => sparkStyle(clock.value, size.value, 2));
  const sparkStyles = [spark1Style, spark2Style, spark3Style];

  if (phase === 'off') return null;

  return (
    <Animated.View
      testID="intro"
      accessibilityViewIsModal
      style={[styles.overlay, phase === 'hold' ? null : plateStyle]}>
      {face === 'video' ? <IntroVideo onStart={onStart} onEnd={onEnd} onFail={onFail} /> : null}
      {face === 'logo' ? (
        <Animated.View testID="intro-logo" pointerEvents="none" onLayout={onMarkLayout} style={[styles.mark, logoStyle]}>
          <View testID="intro-hands" style={[styles.layer, handsPlace]}>
            <Image source={hands} resizeMode="stretch" accessible={false} style={styles.fill} />
          </View>
          {sparkImages.map((source, k) => (
            <Animated.View
              key={k}
              testID={`intro-spark-${k + 1}`}
              style={[styles.layer, sparkPlaces[k], sparkStyles[k]]}>
              <Image source={source} resizeMode="stretch" accessible={false} style={styles.fill} />
            </Animated.View>
          ))}
        </Animated.View>
      ) : null}
      <Animated.View pointerEvents="none" testID="intro-glow" style={[styles.glow, glowStyle]}>
        <Image source={glow} resizeMode="stretch" accessible={false} style={styles.fill} />
      </Animated.View>
      <Pressable
        testID="intro-skip"
        accessibilityRole="button"
        accessibilityLabel="דילוג על הפתיח"
        onPress={() => send('tap')}
        style={StyleSheet.absoluteFill}
      />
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
  // Full width on a phone, like the logo on the splash.
  mark: { width: '100%', maxWidth: 560, aspectRatio: 1 },
  layer: { position: 'absolute' },
  glow: {
    position: 'absolute',
    width: '150%',
    aspectRatio: 1,
    left: '50%',
    top: '50%',
    marginLeft: '-75%',
    marginTop: '-75%',
  },
  // Web sizes an Image to its file unless width and height are given.
  fill: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
});
