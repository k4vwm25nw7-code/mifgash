import { useSyncExternalStore } from 'react';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useReducedMotion } from 'react-native-reanimated';

import { TabBar } from '@/components/TabBar';
import { colors } from '@/components/theme';
import { tabSwitchAnimation } from '@/lib/modalMotion';

// The navigator calls tabBar as a plain function; render the bar as a
// component so it can use hooks.
const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

const subscribeNoop = () => () => {};

// False during the static render and hydration, then true. That keeps the
// first HTML free of a tab fade, and turns the crossfade on after mount.
function useTabsReady(): boolean {
  return useSyncExternalStore(subscribeNoop, () => true, () => false);
}

// The main pages. The bar shows the viewer's tabs (tabItems) and ignores the
// others, so every route stays declared and every URL keeps working.
export default function TabsLayout() {
  const reduce = useReducedMotion();
  // 'none' on the first render, including the static HTML. After hydration, tabs
  // crossfade — js-tabs accepts animation: 'fade' — unless reduced motion is on.
  const ready = useTabsReady();
  return (
    <Tabs
      tabBar={renderTabBar}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        sceneStyle: { backgroundColor: colors.background },
        animation: tabSwitchAnimation(ready, reduce),
      }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="favorites" />
      <Tabs.Screen name="my-bookings" />
      <Tabs.Screen name="dashboard" />
      <Tabs.Screen name="availability" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
