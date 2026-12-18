import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { listInAppNotices, markInAppNoticeRead, type InAppNotice } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { compactNoticeLine } from '@/lib/inAppNoticeLine';

import { colors, radius, space, type as textType } from './theme';

// Unread notices stored when there was no WhatsApp send and no deliverable email.
// Each row is one short line. A missing table hides the block instead of breaking the page.
export function InAppNotices() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [rows, setRows] = useState<InAppNotice[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!userId) return;
    listInAppNotices().then(setRows).catch(() => setRows([]));
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!userId || rows.length === 0) return null;

  async function dismiss(id: string) {
    setBusyId(id);
    try {
      await markInAppNoticeRead(id);
      setRows((prev) => prev.filter((row) => row.id !== id));
    } catch {
      // Leave the row; the person can try again.
    } finally {
      setBusyId(null);
    }
  }

  return (
    <View style={styles.list}>
      {rows.map((row) => {
        const line = compactNoticeLine(row.body, row.title);
        return (
          <View key={row.id} style={styles.row}>
            <Text style={styles.line} numberOfLines={2}>
              {line}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`הבנתי: ${row.title}`}
              disabled={busyId === row.id}
              onPress={() => void dismiss(row.id)}
              style={styles.dismiss}>
              <Text style={styles.dismissText}>{busyId === row.id ? '…' : 'הבנתי'}</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingStart: space.md,
    paddingEnd: space.xs,
    paddingVertical: space.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  line: { ...textType.small, color: colors.text, flex: 1, minWidth: 0 },
  dismiss: { minHeight: 44, paddingHorizontal: space.sm, justifyContent: 'center', flexShrink: 0 },
  dismissText: { ...textType.small, color: colors.primary },
});
