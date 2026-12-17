import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

import { keyboardOverlap } from './keyboardLift';

// Height of the on-screen keyboard that covers the bottom of the page. iOS Safari
// shrinks only the visual viewport when the keyboard opens, so fixed bottom UI
// has to lift itself by this much. Pinch-zoom reports 0. Native reports the
// keyboard height; callers decide whether applying it would move the UI twice.
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (Platform.OS === 'ios' || Platform.OS === 'android') {
      const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
      const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
      const show = Keyboard.addListener(showEvent, (e) => setInset(keyboardOverlap(e.endCoordinates.height)));
      const hide = Keyboard.addListener(hideEvent, () => setInset(0));
      return () => {
        show.remove();
        hide.remove();
      };
    }
    const viewport = Platform.OS === 'web' ? window.visualViewport : null;
    if (!viewport) return;
    const update = () =>
      setInset(viewport.scale > 1 ? 0 : keyboardOverlap(window.innerHeight - viewport.height - viewport.offsetTop));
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
