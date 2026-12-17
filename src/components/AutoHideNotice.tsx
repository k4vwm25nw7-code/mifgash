import { useEffect, useRef, useState, type ReactNode } from 'react';
import { type LayoutChangeEvent, type StyleProp, View, type ViewStyle } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { crossfade, quick } from '@/components/motion';
import { NOTICE_AUTO_HIDE_MS, scheduleAutoHide } from '@/lib/autoHide';

type NoticeKey = string | number | boolean | null | undefined;

// Wraps a one-shot confirmation notice: after 10s it fades and collapses (so the
// content below slides up instead of jumping), then calls onHide to unmount it.
// The countdown restarts whenever `noticeKey` changes (a new notice).
export function AutoHideNotice(props: {
  noticeKey?: NoticeKey;
  onHide: () => void;
  // Defaults to the 10s confirmation. Undos pass UNDO_MS (5s).
  ms?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  // Keying by the notice resets the leaving state when a new notice replaces it.
  return <NoticeBody key={String(props.noticeKey)} {...props} />;
}

function NoticeBody({
  onHide,
  ms = NOTICE_AUTO_HIDE_MS,
  style,
  children,
}: {
  noticeKey?: NoticeKey;
  onHide: () => void;
  ms?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const onHideRef = useRef(onHide);
  useEffect(() => {
    onHideRef.current = onHide;
  });
  const [leaving, setLeaving] = useState(false);
  const height = useSharedValue<number | null>(null);
  const progress = useSharedValue(1);

  useEffect(() => scheduleAutoHide(() => setLeaving(true), ms), [ms]);

  useEffect(() => {
    if (!leaving) return;
    function notifyHidden() {
      onHideRef.current();
    }
    progress.value = withTiming(0, reduce ? crossfade : quick, (finished) => {
      if (finished) runOnJS(notifyHidden)();
    });
  }, [leaving, progress, reduce]);

  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    ...(height.value === null ? null : { height: height.value * progress.value }),
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    // Only the natural height, measured before the collapse starts.
    if (!leaving) height.value = e.nativeEvent.layout.height;
  };

  return (
    <Animated.View
      style={[animated, { overflow: 'hidden' }]}
      pointerEvents={leaving ? 'none' : 'auto'}
      aria-hidden={leaving}>
      {/* The caller's style (padding, width) sits inside, so the measured height includes it. */}
      <View style={style} onLayout={onLayout}>
        {children}
      </View>
    </Animated.View>
  );
}
