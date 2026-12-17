import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AutoHideNotice } from '@/components/AutoHideNotice';
import { PressableScale } from '@/components/PressableScale';
import { colors, fonts, radius, shadow, space, type } from '@/components/theme';
import { UNDO_MS } from '@/lib/autoHide';
import { useFavorites } from '@/lib/favoritesContext';

// Shown after a favorite is removed. The removal already happened; ביטול puts it back.
export function FavoriteUndoBanner() {
  const { undoTutorId, undoFavorite, dismissFavoriteUndo } = useFavorites();
  const { bottom } = useSafeAreaInsets();
  if (!undoTutorId) return null;

  return (
    <View pointerEvents="box-none" style={[styles.dock, { bottom: bottom + 72 }]}>
      <AutoHideNotice noticeKey={undoTutorId} ms={UNDO_MS} onHide={dismissFavoriteUndo}>
        <View accessibilityLiveRegion="polite" style={styles.bar}>
          <Text style={styles.message}>הוסר מהמועדפים</Text>
          <PressableScale accessibilityRole="button" accessibilityLabel="ביטול" onPress={() => void undoFavorite()} hitSlop={6} style={styles.undo}>
            <Text style={styles.undoLabel}>ביטול</Text>
          </PressableScale>
        </View>
      </AutoHideNotice>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', start: space.lg, end: space.lg, zIndex: 50 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingStart: space.lg,
    paddingEnd: space.sm,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.text,
    boxShadow: shadow.lifted,
  },
  message: { ...type.label, color: colors.onPrimary, flex: 1 },
  undo: { minHeight: 44, paddingHorizontal: space.md, alignItems: 'center', justifyContent: 'center' },
  undoLabel: { ...type.label, fontWeight: fonts.bold, color: colors.onPrimary },
});
