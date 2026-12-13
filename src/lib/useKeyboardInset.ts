import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

// Height of the on-screen keyboard that covers the bottom of the page. iOS Safari
// shrinks only the visual viewport when the keyboard opens, so fixed bottom UI
// has to lift itself by this much. Always 0 on native and while pinch-zoomed.
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const viewport = Platform.OS === 'web' ? window.visualViewport : null;
    if (!viewport) return;
    const update = () =>
      setInset(viewport.scale > 1 ? 0 : Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop)));
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  return inset;
}
