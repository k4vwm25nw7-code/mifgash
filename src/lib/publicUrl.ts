import { useSyncExternalStore } from 'react';

const subscribeNoop = () => () => {};

// The origin for links that leave the app; null during the static render.
export function usePublicOrigin(): string | null {
  return useSyncExternalStore(
    subscribeNoop,
    () => window.location.origin,
    () => null,
  );
}

export function publicBase(): string {
  return process.env.EXPO_BASE_URL ?? '';
}
