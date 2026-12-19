import type { ReactNode } from 'react';
import Animated, { FadeOut, LinearTransition, ReduceMotion } from 'react-native-reanimated';

import { LIST_EXIT_MS, LIST_REFLOW_MS } from './motion';

// Built once. ReduceMotion.System drops the movement when the OS (or the
// browser's prefers-reduced-motion) asks for it, and the row just disappears.
const exiting = FadeOut.duration(LIST_EXIT_MS).reduceMotion(ReduceMotion.System);
const layout = LinearTransition.duration(LIST_REFLOW_MS).reduceMotion(ReduceMotion.System);

// Wraps one row of a list that can lose an item (a cancelled lesson, an
// unsaved favorite, a tutor leaving the pending queue). The exiting fade
// plays as the row unmounts; layout slides the rows under it into the gap.
// `reflow={false}` leaves out the layout transition, for lists that are hidden
// and shown again (a revealed row would otherwise slide in from its old spot).
export function ListItem({ children, reflow = true }: { children: ReactNode; reflow?: boolean }) {
  return (
    <Animated.View collapsable={false} exiting={exiting} layout={reflow ? layout : undefined}>
      {children}
    </Animated.View>
  );
}
