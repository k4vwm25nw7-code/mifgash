import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { listInAppNotices, markInAppNoticeRead, type InAppNotice } from '@/lib/api';
import { useAuth } from '@/lib/auth';

import { Section } from './Section';
import { colors, space, type as textType } from './theme';

// Unread notices stored when there was no WhatsApp send and no deliverable email.
// A missing table (before the migration) hides the block instead of breaking the page.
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
    <Section title="הודעות">
      <View style={styles.list}>
        {rows.map((row) => (
          <View key={row.id} style={styles.row}>
            <Text style={textType.body}>{row.title}</Text>
            <Text style={styles.body}>{row.body}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`הבנתי: ${row.title}`}
              disabled={busyId === row.id}
              onPress={() => void dismiss(row.id)}
              style={styles.dismiss}>
              <Text style={styles.dismissText}>{busyId === row.id ? '…' : 'הבנתי'}</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  row: { gap: space.xs },
  body: { ...textType.small, color: colors.muted },
  dismiss: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  dismissText: { ...textType.small, color: colors.primary },
});
