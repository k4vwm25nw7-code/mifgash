import { StyleSheet, Text, View } from 'react-native';

import type { Review } from '@/lib/api';
import { finalConfirm } from '@/lib/confirm';
import { ANONYMOUS_STUDENT_LABEL, averageRating, countLabel, reviewerName, TIME_ZONE } from '@/lib/domain';

import { Button } from './Button';
import { ContentActions } from './ContentActions';
import { SectionHeader } from './Section';
import { EmptyState } from './States';
import { colors, fonts, space, type, ui } from './theme';

const stars = (rating: number) => '★'.repeat(rating) + '☆'.repeat(5 - rating);
const dateOf = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { timeZone: TIME_ZONE });

// Reviewers show only the student's first name. `onDelete` (admins) adds a
// delete button behind a final confirm.
export function ReviewList({
  reviews,
  onDelete,
  returnTo = '/tutor',
  blockedReviewIds,
}: {
  reviews: Review[];
  onDelete?: (id: string) => void;
  returnTo?: string;
  // Review ids whose author this person already blocked. Already loaded; no extra lookup.
  blockedReviewIds?: ReadonlySet<string>;
}) {
  const average = averageRating(reviews.map((r) => r.rating));

  async function confirmDelete(id: string) {
    if (await finalConfirm('למחוק את הביקורת?', 'הביקורת תוסר מהפרופיל לצמיתות.')) onDelete?.(id);
  }

  return (
    <View style={styles.wrap}>
      <SectionHeader>ביקורות</SectionHeader>
      {average === null ? (
        <EmptyState title="עדיין אין ביקורות." />
      ) : (
        <Text style={styles.average}>
          ★ {average} · {countLabel(reviews.length, 'ביקורת אחת', '# ביקורות')}
        </Text>
      )}
      {reviews.map((r) => (
        <View key={r.id} style={ui.card}>
          <Text style={styles.stars} aria-label={`דירוג ${r.rating} מתוך 5`}>
            {stars(r.rating)}
          </Text>
          {r.body ? <Text style={ui.text}>{r.body}</Text> : null}
          <Text style={ui.muted}>
            {reviewerName(r.student_first_name)} · {dateOf(r.created_at)}
            {r.updated_at ? ` · נערך ${dateOf(r.updated_at)}` : ''}
          </Text>
          <ContentActions
            report={{ targetType: 'review', targetId: r.id }}
            block={{ kind: 'review', reviewId: r.id }}
            returnTo={returnTo}
            initiallyBlocked={blockedReviewIds?.has(r.id) ?? false}
          />
          {onDelete ? (
            <View style={styles.actions}>
              <Button
                title="מחיקה"
                accessibilityLabel={
                  reviewerName(r.student_first_name) === ANONYMOUS_STUDENT_LABEL
                    ? `מחיקת הביקורת מ־${dateOf(r.created_at)}`
                    : `מחיקת הביקורת של ${reviewerName(r.student_first_name)}`
                }
                variant="destructive"
                onPress={() => void confirmDelete(r.id)}
              />
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  average: { ...type.body, fontWeight: fonts.bold, color: colors.text },
  stars: { ...type.body, color: colors.warning, letterSpacing: 2 },
  actions: { alignItems: 'flex-start' },
});
