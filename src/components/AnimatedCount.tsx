import { useEffect, useRef, useState } from 'react';
import { type StyleProp, type TextStyle } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import {
  canTickCount,
  COUNT_TICK_MS,
  countTickSteps,
  textWithCount,
  type CountSnapshot,
} from '@/lib/countMotion';

import { crossfade } from './motion';

function playCrossfade(opacity: SharedValue<number>): void {
  opacity.value = 0;
  opacity.value = withTiming(1, crossfade);
}

type Props = {
  count: number | null;
  text: string;
  style?: StyleProp<TextStyle>;
  // While a new count is loading, remember the previous number so the next
  // one can tick up from it, but show `text` (the loading label) until it
  // arrives. The spinner is the other loading signal. Turn this off when the
  // empty text must show (a failure).
  holdOnNull?: boolean;
  // The search line ticks. The filter button does not: that label is the
  // action ("הצגת 12 בעלי מקצוע"), so the moment it shows a number it has to
  // be the list the tap will open. It crossfades instead.
  tick?: boolean;
};

// The search line ("נמצאו 12 מורים") and the filter button ("הצגת 12 בעלי מקצוע").
// On the search line the digits step when the phrase stays the same. The
// filter button crossfades (`tick={false}`): that sentence is what the tap
// promises, so it never shows a number the list does not have. Reduced motion
// crossfades either way. While a held count is still loading, the loading
// label is what is on screen; the previous number is only remembered as the
// start of the next tick.
export function AnimatedCount({ count, text, style, holdOnNull = false, tick = true }: Props) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(text);
  const shownText = useRef(text);
  const shownCount = useRef<number | null>(count);
  const tickFrom = useRef<CountSnapshot | null>(count === null ? null : { count, text });
  const opacity = useSharedValue(1);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    if (count === null && holdOnNull && tickFrom.current) {
      if (shownText.current !== text) {
        shownText.current = text;
        shownCount.current = null;
        setShown(text);
        playCrossfade(opacity);
      }
      return;
    }
    if (shownText.current === text && shownCount.current === count) return;
    const from = tickFrom.current;
    const to: CountSnapshot | null = count === null ? null : { count, text };
    tickFrom.current = to;
    if (!tick || !canTickCount(from, to, reduce) || to === null || from === null) {
      shownText.current = text;
      shownCount.current = count;
      setShown(text);
      if (from?.text !== text) playCrossfade(opacity);
      return;
    }
    const steps = countTickSteps(from.count, to.count);
    shownText.current = text;
    if (steps.length === 0) {
      shownCount.current = count;
      setShown(text);
      return;
    }
    let index = 0;
    const timer = setInterval(() => {
      const value = steps[index] ?? to.count;
      index += 1;
      const done = index >= steps.length;
      shownCount.current = done ? to.count : value;
      const next = done ? text : textWithCount(text, value);
      shownText.current = done ? text : next;
      setShown(next);
      if (done) clearInterval(timer);
    }, COUNT_TICK_MS);
    return () => clearInterval(timer);
  }, [count, text, reduce, holdOnNull, tick, opacity]);

  return (
    <Animated.Text style={[style, fade]} accessibilityLabel={shown}>
      {shown}
    </Animated.Text>
  );
}
