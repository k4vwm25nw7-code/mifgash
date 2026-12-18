import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { AmbientBackground } from '@/components/AmbientBackground';
import { LoadingState } from '@/components/States';
import { colors } from '@/components/theme';
import { expandTutorId } from '@/lib/domain';

// Short public profile link: /t?id=<22-char id> redirects to /tutor?id=<uuid>.
export default function ShortTutorLink() {
  const { id } = useLocalSearchParams<{ id?: string }>();

  useEffect(() => {
    const param = typeof id === 'string' ? id : Array.isArray(id) ? id[0] : undefined;
    const uuid = param ? expandTutorId(param) : null;
    if (uuid) router.replace({ pathname: '/tutor', params: { id: uuid } });
    else router.replace('/');
  }, [id]);

  return (
    <View style={styles.page}>
      <AmbientBackground sheet={false} />
      <LoadingState label="טוענים את הפרופיל" />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
});
