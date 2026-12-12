import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { LoadingState } from '@/components/States';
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

  return <LoadingState label="טוענים את הפרופיל" />;
}