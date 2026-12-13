import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';

import { TabBar } from '@/components/TabBar';
import { colors } from '@/components/theme';

// The navigator calls tabBar as a plain function; render the bar as a
// component so it can use hooks.
const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

// The main pages. The bar shows the viewer's tabs (tabItems) and ignores the
// others, so every route stays declared and every URL keeps working.
export default function TabsLayout() {
  return (
    <Tabs
      tabBar={renderTabBar}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        sceneStyle: { backgroundColor: colors.background },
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
