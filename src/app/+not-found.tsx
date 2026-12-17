import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { FindProButton } from '@/components/FindProButton';
import { ScreenShell } from '@/components/ScreenShell';
import { space } from '@/components/theme';

export default function NotFound() {
  return (
    <ScreenShell
      title="הדף לא נמצא"
      subtitle="ייתכן שהקישור שגוי או שהדף הוסר."
      back={null}>
      <View style={styles.action}>
        <FindProButton onPress={() => router.dismissTo('/')} />
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  action: { paddingTop: space.sm },
});