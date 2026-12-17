import { Link } from 'expo-router';
import { memo, useRef, type ComponentRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  bidiPlaceName,
  cardPlaceLabel,
  DEMO_TUTOR_LABEL,
  profilePrice,
  tutorSubjectsDisplayLine,
  type LocalityMatch,
  type Tutor,
} from '@/lib/domain';

import { Avatar } from './Avatar';
import { Badge } from './Badge';
import { FavoriteButton } from './FavoriteButton';
import { rectOf, setExpandOrigin } from './expand';
import { PressableScale } from './PressableScale';
import { Skeleton, useShimmer } from './Skeleton';
import { colors, radius, shadow, space, type } from './theme';
import { useEnter } from './useEnter';

const CARD_AVATAR = 60;

type CardProps = {
  tutor: Tutor;
  index?: number;
  match?: LocalityMatch | null;
  favorite?: boolean;
  // Subjects the search is filtered to; those lead the subject line.
  preferredSubjects?: readonly string[];
};

// Memoized: the search list re-renders on hero collapse and sheet changes.
export const TutorCard = memo(function TutorCard({
  tutor,
  index = 0,
  match,
  favorite = true,
  preferredSubjects,
}: CardProps) {
  const avatarRef = useRef<ComponentRef<typeof View>>(null);
  const nameRef = useRef<ComponentRef<typeof Text>>(null);
  const entering = useEnter(index);
  const place = cardPlaceLabel(tutor, match);
  const subjects = tutorSubjectsDisplayLine(tutor, preferredSubjects);
  const price = profilePrice(tutor.services, tutor.price_ils);

  // Measured on press-in, before the link navigates, so the profile can grow
  // its avatar and name out of this card.
  function captureOrigin() {
    const avatar = rectOf(avatarRef.current);
    const name = rectOf(nameRef.current);
    if (avatar && name) setExpandOrigin({ tutor, avatar, name });
  }

  return (
    <Animated.View style={entering}>
      <View style={styles.card}>
        <Link href={{ pathname: '/tutor', params: { id: tutor.id } }} prefetch asChild>
          <PressableScale
            accessibilityRole="link"
            accessibilityLabel={[tutor.display_name, subjects, place].filter(Boolean).join(', ')}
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
                {subjects}
              </Text>
              {tutor.is_demo || place ? (
                <View style={styles.badges}>
                  {tutor.is_demo ? <Badge label={DEMO_TUTOR_LABEL} tone="notice" clip={false} /> : null}
                  {place ? <Badge label={bidiPlaceName(place)} clip={false} /> : null}
                </View>
              ) : null}
            </View>
          </PressableScale>
        </Link>
        {/* Outside the link: a button may not sit in an anchor on the web. */}
        <View style={styles.sideCol}>
          {favorite ? <FavoriteButton tutorId={tutor.id} /> : null}
          {price ? (
            <>
              <Text style={styles.price} numberOfLines={1}>
                {price.price}
              </Text>
              {price.per ? <Text style={styles.per}>{price.per}</Text> : null}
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
        <Skeleton shimmer={shimmer} style={styles.skeletonBadge} />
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
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.xs, alignSelf: 'flex-start', maxWidth: '100%' },
  // Heart on top, price below when present; same column on every card.
  sideCol: { alignItems: 'flex-end', flexShrink: 0, alignSelf: 'flex-end', gap: 2 },
  price: { ...type.price, color: colors.text, flexShrink: 0 },
  per: { ...type.caption, color: colors.muted },
  skeletonCard: { boxShadow: 'none' },
  skeletonAvatar: { width: CARD_AVATAR, height: CARD_AVATAR, borderRadius: CARD_AVATAR / 2 },
  skeletonName: { width: '55%', height: 18, marginVertical: 4 },
  skeletonLine: { width: '80%', height: 12, marginVertical: 4 },
  skeletonBadge: { width: 64, height: 22, borderRadius: radius.pill },
  skeletonPrice: { width: 52, height: 44, borderRadius: radius.md, alignSelf: 'flex-end' },
});
