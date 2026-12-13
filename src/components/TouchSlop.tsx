import { Platform, View } from 'react-native';

// Grows a small control's touch area by `v` px above and below without changing
// its layout. Native reads `hitSlop={slop(v)}` on the Pressable; web ignores
// hitSlop, so the Pressable also renders <TouchSlop v={v} /> as its last child: a
// transparent box past its edges whose clicks bubble to the Pressable.
export const slop = (v: number) => ({ top: v, bottom: v, left: 0, right: 0 });

export function TouchSlop({ v }: { v: number }) {
  if (Platform.OS !== 'web') return null;
  return <View aria-hidden style={{ position: 'absolute', top: -v, bottom: -v, left: 0, right: 0 }} />;
}
