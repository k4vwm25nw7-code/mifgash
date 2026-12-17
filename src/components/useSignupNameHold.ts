import { useEffect, useState } from 'react';

import { signupNameArmed, subscribeSignupName } from '@/lib/signupName';

// Unknown until the effect reads storage, so the first paint matches the static HTML.
export function useSignupNameHold(userId: string | null): boolean | null {
  const [hold, setHold] = useState<boolean | null>(null);
  useEffect(() => {
    if (!userId) return;
    const sync = () => setHold(signupNameArmed(userId));
    const unsubscribe = subscribeSignupName(sync);
    sync();
    return unsubscribe;
  }, [userId]);
  return userId ? hold : false;
}
