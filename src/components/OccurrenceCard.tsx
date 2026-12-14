import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { PressableScale } from '@/components/PressableScale';
import { colors, fonts, radius, shadow, space, type } from '@/components/theme';
import type { Occurrence } from '@/lib/domain';
import { formatTimeRange } from '@/lib/format';

type Props = {
  occurrence: Occurrence;
  studentName: string;
  lessonTypeName?: string;
  // Opens the student's card.
  onOpenStudent?: () => void;
  children?: ReactNode;
};

// One lesson of a regular student's weekly series, outlined to set it apart
// from lessons booked in the app.
export function OccurrenceCard({ occurrence: o, studentName, lessonTypeName, onOpenStudent, children }: Props) {
  return (
    <View style={[styles.card, o.cancelled && styles.cancelled]}>
      <View style={styles.head}>
        <Text style={[styles.time, o.cancelled && styles.struck]}>{formatTimeRange(o.start, o.end)}</Text>
        <View style={styles.badges}>
          <Badge label="שיעור קבוע" tone="brand" />
          {o.moved ? <Badge label="הועבר" /> : null}
          {o.cancelled ? <Badge label="בוטל הפעם" tone="notice" /> : null}
        </View>
      </View>
      {onOpenStudent ? (
        <PressableScale accessibilityRole="link" onPress={onOpenStudent} style={styles.nameLink}>
          <Text style={styles.name}>{studentName}</Text>
        </PressableScale>
      ) : (
        <Text style={styles.name}>{studentName}</Text>
      )}
      {lessonTypeName ? <Text style={styles.muted}>{lessonTypeName}</Text> : null}
      {o.note ? (
        <Text style={styles.note} numberOfLines={3}>
          {o.note}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.background,
    boxShadow: shadow.card,
  },
  cancelled: { borderColor: colors.border, backgroundColor: colors.surface },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  time: { ...type.heading, color: colors.text, fontVariant: ['tabular-nums'] },
  struck: { textDecorationLine: 'line-through', color: colors.muted },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  nameLink: { alignSelf: 'flex-start' },
  name: { ...type.body, fontWeight: fonts.bold, color: colors.primary },
  muted: { ...type.small, color: colors.muted },
  note: {
    ...type.small,
    color: colors.text,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    padding: space.sm,
  },
});
