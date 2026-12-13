import { useEffect, useState, type ComponentProps, type ComponentType } from 'react';
import { Platform } from 'react-native';

import type { BottomSheet as RealBottomSheet } from './BottomSheet';

type Props = ComponentProps<typeof RealBottomSheet>;

let loaded: ComponentType<Props> | null = null;
let loading: Promise<ComponentType<Props>> | null = null;

// The sheet pulls in gesture-handler, so it is its own chunk. A failed load
// (offline) is not cached: the next open tries again.
function loadSheet(): Promise<ComponentType<Props>> {
  loading ??= import('./BottomSheet')
    .then((mod) => (loaded = mod.BottomSheet))
    .catch((e: unknown) => {
      loading = null;
      throw e;
    });
  return loading;
}

// Same props as BottomSheet. Nothing renders until the first open; the chunk is
// fetched when the browser is idle, so the first tap rarely waits for it.
export function BottomSheet(props: Props) {
  const { open, onClose } = props;
  const [Sheet, setSheet] = useState<ComponentType<Props> | null>(() => loaded);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const prefetch = () => void loadSheet().catch(() => {});
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(prefetch);
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(prefetch, 1);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!open || Sheet) return;
    let active = true;
    loadSheet()
      .then((component) => {
        if (active) setSheet(() => component);
      })
      .catch(() => {
        // Offline: close, so the next open tries the download again.
        if (active) onClose();
      });
    return () => {
      active = false;
    };
  }, [open, Sheet, onClose]);

  return Sheet ? <Sheet {...props} /> : null;
}
