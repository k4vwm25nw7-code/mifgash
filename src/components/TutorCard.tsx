import { Link } from 'expo-router';
import { memo, useRef, type ComponentRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { distanceLabel, FREE_PRICE_LABEL, tutorSubjectsDisplayLine, type LocalityMatch, type Tutor, type TutorStats } from '@/lib/domain';

import { Avatar } from './Avatar';
import { Badge } from './Badge';
import { FavoriteButton } from './FavoriteButton';
import { rectOf, setExpandOrigin } from './expand';
import { PressableScale } from './PressableScale';
import { Skeleton, useShimmer } from './Skeleton';
import { colors, fonts, radius, shadow, space, type } from './theme';
import { useEnter } from './useEnter';

export function modeLabel(t: Pick<Tutor, 'online' | 'in_person'>): string {
  if (t.online && t.in_person) return 'היברידי';
  return t.online ? 'אונליין' : 'פרונטלי';
}

// "מרכז", or "מרכז +2" when the tutor covers more regions.
function regionsLabel(regions: string[]): string | null {
  if (regions.length === 0) return null;
  return regions.length === 1 ? regions[0] : `${regions[0]} \u2066+${regions.length - 1}\u2069`;
}

const CARD_AVATAR = 60;

// Badges for the card. With a student locality: the teaching mode and the
// approximate distance for tutors who travel there, "אונליין" for tutors
// shown only because they teach online. Without one: mode and legacy regions.
function cardBadges(tutor: Tutor, match: LocalityMatch | null | undefined): { mode: string; place: string | null } {
  if (match?.kind === 'online') return { mode: 'אונליין', place: null };
  if (match?.kind === 'covers') return { mode: modeLabel(tutor), place: match.km === null ? null : distanceLabel(match.km) };
  const mode = modeLabel(tutor);
  // Online-only tutors list "אונליין" as a legacy region too; show it once.
  return { mode, place: regionsLabel(tutor.regions.filter((r) => r !== mode)) };
}

type CardProps = {
  tutor: Tutor;
  index?: number;
  match?: LocalityMatch | null;
  favorite?: boolean;
  stats?: TutorStats;
  // True when tutors_available_week includes this tutor. One list for the page.
  availableThisWeek?: boolean;
};

function tutorRatingLine(stats: TutorStats | undefined): string | null {
  if (!stats || stats.review_count < 1 || stats.rating_avg === null) return null;
  const avg = Math.round(stats.rating_avg * 10) / 10;
  return `★ ${avg} (${stats.review_count})`;
}

// Memoized: the search list re-renders on hero collapse and sheet changes.
export const TutorCard = memo(function TutorCard({
  tutor,
  index = 0,
  match,
  favorite = true,
  stats,
  availableThisWeek = false,
}: CardProps) {
  const avatarRef = useRef<ComponentRef<typeof View>>(null);
  const nameRef = useRef<ComponentRef<typeof Text>>(null);
  const entering = useEnter(index);
  const { mode, place } = cardBadges(tutor, match);

  // Measured on press-in, before the link navigates, so the profile can grow
  // its avatar and name out of this card.
  function captureOrigin() {
    const avatar = rectOf(avatarRef.current);
    const name = rectOf(nameRef.current);
    if (avatar && name) setExpandOrigin({ tutor, avatar, name });
  }

  const ratingLine = tutorRatingLine(stats);

  return (
    <Animated.View style={entering}>
      <View style={styles.card}>
        <Link href={{ pathname: '/tutor', params: { id: tutor.id } }} prefetch asChild>
          <PressableScale
            accessibilityRole="link"
            accessibilityLabel={[
              tutor.display_name,
              tutorSubjectsDisplayLine(tutor),
              mode,
              place,
              availableThisWeek ? 'פנוי השבוע' : null,
            ]
              .filter(Boolean)
              .join(', ')}
            onPressIn={captureOrigin}
            style={styles.cardLink}>
            <View ref={avatarRef}>
              <Avatar name={tutor.display_name} uri={tutor.photo_url} seed={tutor.id} size={CARD_AVATAR} />
            </View>
            <View style={styles.body}>
              <Text ref={nameRef} style={styles.name} numberOfLines={1}>
                {tutor.display_name}
              </Text>
              <Text style={styles.subjects} numberOfLines={1}>
                {tutorSubjectsDisplayLine(tutor)}
              </Text>
              {ratingLine ? <Text style={styles.rating}>{ratingLine}</Text> : null}
              <View style={styles.badges}>
                <Badge label={mode} tone="brand" clip={false} />
                {place ? <Badge label={place} clip={false} /> : null}
              </View>
              {availableThisWeek ? (
                <View style={styles.badges}>
                  <Badge label="פנוי השבוע" tone="brand" clip={false} />
                </View>
              ) : null}
            </View>
          </PressableScale>
        </Link>
        {/* Outside the link: a button may not sit in an anchor on the web. */}
        <View style={styles.sideCol}>
          {favorite ? <FavoriteButton tutorId={tutor.id} /> : null}
          {tutor.price_ils === 0 ? (
            <Text style={styles.price}>{FREE_PRICE_LABEL}</Text>
          ) : tutor.price_ils !== null ? (
            <>
              <Text style={styles.priceCaption}>החל מ-</Text>
              <Text style={styles.price}>₪{tutor.price_ils}</Text>
              <Text style={styles.priceCaption}>לשיעור</Text>
            </>
          ) : null}
        </View>
      </View>
    </Animated.View>
  );
});

// Same footprint as TutorCard, so nothing jumps when results arrive.
export function TutorCardSkeleton() {
  const shimmer = useShimmer();
  return (
    <View style={[styles.card, styles.skeletonCard]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Skeleton shimmer={shimmer} style={styles.skeletonAvatar} />
      <View style={styles.body}>
        <Skeleton shimmer={shimmer} style={styles.skeletonName} />
        <Skeleton shimmer={shimmer} style={styles.skeletonLine} />
        <View style={styles.badges}>
          <Skeleton shimmer={shimmer} style={styles.skeletonBadge} />
          <Skeleton shimmer={shimmer} style={styles.skeletonBadge} />
        </View>
      </View>
      <Skeleton shimmer={shimmer} style={styles.skeletonPrice} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md + 2,
    padding: space.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    boxShadow: shadow.lifted,
  },
  cardLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md + 2 },
  body: { flex: 1, gap: 3, alignItems: 'flex-start' },
  name: { ...type.heading, color: colors.text },
  subjects: { ...type.small, color: colors.muted, alignSelf: 'stretch' },
  rating: { ...type.small, fontWeight: fonts.medium, color: colors.text },
  badges: { flexDirection: 'row', flexWrap: 'nowrap', gap: 6, marginTop: space.xs, alignSelf: 'flex-start', maxWidth: '100%' },
  // Heart on top, price below when present; same column on every card.
  sideCol: { alignItems: 'center', minWidth: 64, alignSelf: 'flex-end', gap: 2 },
  priceCaption: { ...type.caption, color: colors.muted },
  price: { ...type.price, color: colors.text },
  skeletonCard: { boxShadow: 'none' },
  skeletonAvatar: { width: CARD_AVATAR, height: CARD_AVATAR, borderRadius: CARD_AVATAR / 2 },
  skeletonName: { width: '55%', height: 18, marginVertical: 4 },
  skeletonLine: { width: '80%', height: 12, marginVertical: 4 },
  skeletonBadge: { width: 64, height: 22, borderRadius: radius.pill },
  skeletonPrice: { width: 52, height: 44, borderRadius: radius.md, alignSelf: 'flex-end' },
});

