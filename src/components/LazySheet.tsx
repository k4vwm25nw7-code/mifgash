import { lazy, Suspense, useEffect, useState, type ComponentProps } from 'react';
import { Platform } from 'react-native';

import type { BottomSheet as RealBottomSheet } from './BottomSheet';

type Props = ComponentProps<typeof RealBottomSheet>;

const LazyRealBottomSheet = lazy(() =>
  import('./BottomSheet').then((mod) => ({ default: mod.BottomSheet })),
);

export function BottomSheet(props: Props) {
  const { open } = props;
  const [everOpened, setEverOpened] = useState(open);
  if (open && !everOpened) setEverOpened(true);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const prefetch = () => {
      void import('./BottomSheet');
    };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(prefetch);
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(prefetch, 1);
    return () => clearTimeout(t);
  }, []);

  if (!everOpened) return null;

  return (
    <Suspense fallback={null}>
      <LazyRealBottomSheet {...props} />
    </Suspense>
  );
}