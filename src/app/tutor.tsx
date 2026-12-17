import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Dimensions, Platform, StyleSheet, Text, View, type PressableProps } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  runOnUI,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Avatar } from '@/components/Avatar';
import { Badge } from '@/components/Badge';
import { BottomSheet } from '@/components/LazySheet';
import { Button } from '@/components/Button';
import { Chip, ChoiceRow } from '@/components/Chip';
import { ContactBlock } from '@/components/ContactBlock';
import { ContentActions } from '@/components/ContentActions';
import {
  clearExpandOrigin,
  flightAvatar,
  flightName,
  isRealRect,
  peekExpandOrigin,
  rectOf,
  type Flight,
  type Rect,
} from '@/components/expand';
import { FavoriteButton } from '@/components/FavoriteButton';
import { TutorFavoriteButton } from '@/components/TutorFavoriteButton';
import { Glass } from '@/components/Glass';
import {
  COLLAPSE_DISTANCE,
  COLLAPSED_TITLE_SCALE,
  crossfade,
  expand,
  PARALLAX,
  quick,
} from '@/components/motion';
import { PageTitle } from '@/components/PageTitle';
import { BackChevron, Icon } from '@/components/Icon';
import { PressableScale } from '@/components/PressableScale';
import { ReviewList } from '@/components/ReviewList';
import { SlotPicker } from '@/components/SlotPicker';
import { Skeleton, useShimmer } from '@/components/Skeleton';
import { BusyRegion, EmptyState, ErrorState } from '@/components/States';
import { colors, fonts, heroGradient, radius, shadow, space, type, ui } from '@/components/theme';
import {
  availableThisWeek,
  blockRelation,
  deleteReview,
  fetchLocalities,
  getCalendar,
  getLocality,
  getTutor,
  listHiddenReviewIds,
  listReviews,
  unblockUser,
  type Calendar,
  type Review,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  BLOCK_CHECK_FAILED_MESSAGE,
  BLOCKED_PROFILE_TITLE,
  CONTACT_FORBIDDEN_MESSAGE,
  forbidsContact,
  hidesFromLists,
  settleBlockCheck,
  type BlockCheck,
} from '@/lib/moderation';
import {
  cancelAllowedPhrase,
  coverageDetail,
  modeLabel,
  WEEK_OPEN_LABEL,
  DEMO_TUTOR_LABEL,
  formatPrice,
  PACKAGE_PAYMENT_NOTE,
  packageLabel,
  DEMO_TUTOR_NOTE,
  extraLocalityCount,
  formatTutorSubjectLine,
  isUuid,
  tutorShareUrl,
  tutorTerms,
  type LessonType,
  type Locality,
  type Tutor,
} from '@/lib/domain';
import { publicBase, usePublicOrigin } from '@/lib/publicUrl';
import { copyText } from '@/lib/share';

const HERO_HEIGHT = 272;
const HERO_AVATAR = 104;
const HERO_NAME_HEIGHT = 34; // lineHeight of type.title
const BAR_HEIGHT = 56;
const DETAIL_LABEL_WIDTH = 72;
const CTA_BAR = 56 + space.md * 2;
const SCROLL_BOTTOM_PAD = CTA_BAR + space.xxl + space.lg;
const webScrollHide = { scrollbarWidth: 'none' };

function estimateHeroDest(topInset: number, width: number, nameWidth: number): { avatar: Rect; name: Rect } {
  const centerX = width / 2;
  const avatarTop = topInset + BAR_HEIGHT + space.md;
  const avatar: Rect = {
    x: centerX - HERO_AVATAR / 2,
    y: avatarTop,
    width: HERO_AVATAR,
    height: HERO_AVATAR,
  };
  const nameTop = avatarTop + HERO_AVATAR + space.sm;
  const nw = Math.min(Math.max(nameWidth, 48), width - space.lg * 2);
  const name: Rect = {
    x: centerX - nw / 2,
    y: nameTop,
    width: nw,
    height: HERO_NAME_HEIGHT,
  };
  return { avatar, name };
}

function applyFlight(
  flight: Flight,
  target: {
    dx: SharedValue<number>;
    dy: SharedValue<number>;
    scale: SharedValue<number>;
  },
) {
  target.dx.value = flight.dx;
  target.dy.value = flight.dy;
  target.scale.value = flight.scale;
}

function animateExpandIn(progress: SharedValue<number>, reduce: boolean) {
  'worklet';
  progress.value = reduce ? withTiming(1, crossfade) : withSpring(1, expand);
}

function animateExpandOut(progress: SharedValue<number>, reduce: boolean, onDone: () => void) {
  'worklet';
  const done = (finished?: boolean) => {
    'worklet';
    if (finished) scheduleOnRN(onDone);
  };
  progress.value = reduce ? withTiming(0, crossfade, done) : withSpring(0, expand, done);
}

function heroSubjectLabels(tutor: Tutor): string[] {
  const labels = tutor.subjects.map((s) => formatTutorSubjectLine(s, tutor.bagrut_units));
  if (labels.length <= 3) return labels;
  return [...labels.slice(0, 3), `+${labels.length - 3}`];
}

function HeroSubjects({ tutor }: { tutor: Tutor }) {
  const labels = heroSubjectLabels(tutor);
  if (labels.length === 0) return null;
  return (
    <View style={styles.heroChipRow}>
      {labels.map((label) => (
        <Badge key={label} label={label} tone="onBrand" clip={false} />
      ))}
    </View>
  );
}

// Every lesson type on its own row; "לקביעה" opens the booking sheet on it.
function Services({
  types,
  canBook,
  onBook,
}: {
  types: readonly LessonType[];
  canBook: boolean;
  onBook: (id: string) => void;
}) {
  const hasPackage = types.some((t) => packageLabel(t.package_sessions, t.package_price_ils));
  return (
    <View style={styles.services}>
      <Text role="heading" aria-level={2} style={styles.sectionHeading}>
        שירותים
      </Text>
      <View style={styles.servicesCard}>
        {types.map((t, i) => {
          const pkg = packageLabel(t.package_sessions, t.package_price_ils);
          return (
            <View key={t.id}>
              {i > 0 ? <View style={styles.hairline} /> : null}
              <View style={styles.serviceRow}>
                <View style={styles.serviceText}>
                  <Text style={styles.serviceName}>{t.name}</Text>
                  <Text style={ui.muted}>
                    {t.minutes} דק׳ · {formatPrice(t.price_ils)}
                  </Text>
                  {pkg ? <Text style={ui.muted}>{pkg}</Text> : null}
                </View>
                {canBook ? (
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={`לקביעה: ${t.name}`}
                    onPress={() => onBook(t.id)}
                    style={styles.serviceBook}>
                    <Text style={styles.serviceBookLabel}>לקביעה</Text>
                  </PressableScale>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
      {hasPackage ? <Text style={ui.muted}>{PACKAGE_PAYMENT_NOTE}</Text> : null}
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

// The tutor's base locality: undefined while loading, null when unset or unavailable.
function useBaseLocality(id: number | null): Locality | null | undefined {
  const [loaded, setLoaded] = useState<{ id: number; locality: Locality | null } | null>(null);
  useEffect(() => {
    if (id == null) return;
    let active = true;
    getLocality(id)
      .then((locality) => active && setLoaded({ id, locality }))
      .catch(() => active && setLoaded({ id, locality: null }));
    return () => {
      active = false;
    };
  }, [id]);
  if (id == null) return null;
  return loaded?.id === id ? loaded.locality : undefined;
}

// How many extras lie outside the radius: undefined while loading, 0 when the
// summary does not mention them (no extras, or no base locality).
function useExtraCount(tutor: Tutor, base: Locality | null | undefined): number | undefined {
  const { extra_locality_ids: extras, radius_km: radiusKm } = tutor;
  const needed = extras.length > 0 && tutor.base_locality_id != null;
  const [all, setAll] = useState<readonly Locality[] | null>(null);
  useEffect(() => {
    if (!needed) return;
    let active = true;
    fetchLocalities()
      .then((list) => active && setAll(list))
      .catch(() => active && setAll([]));
    return () => {
      active = false;
    };
  }, [needed]);
  if (!needed) return 0;
  if (!all || base === undefined) return undefined;
  return extraLocalityCount(base, radiusKm, extras, all);
}

// True when tutors_available_week includes this tutor. A failed load hides the chip.
function useListedThisWeek(tutorId: string | undefined): boolean {
  const [listed, setListed] = useState(false);
  useEffect(() => {
    if (!tutorId) return;
    let active = true;
    const controller = new AbortController();
    availableThisWeek(controller.signal).then(
      (ids) => {
        if (active) setListed(Array.isArray(ids) && ids.includes(tutorId));
      },
      () => {
        if (active) setListed(false);
      },
    );
    return () => {
      active = false;
      controller.abort();
    };
  }, [tutorId]);
  return listed;
}

function ProfileDetails({ tutor, listedThisWeek }: { tutor: Tutor; listedThisWeek: boolean }) {
  const base = useBaseLocality(tutor.base_locality_id);
  const extraCount = useExtraCount(tutor, base);
  const mode = modeLabel(tutor);
  const levels = tutor.levels.join(', ');
  const onlineOnly = tutor.online && !tutor.in_person;
  // "מגיע/ה עד 15 ק״מ מרמת גן" under "הגעה"; the legacy regions under "אזורים" without a base.
  const area =
    base === undefined || extraCount === undefined
      ? { label: 'הגעה', value: '' }
      : coverageDetail(base, tutor.radius_km, extraCount, tutor.regions);
  const showArea = area.value && !(onlineOnly && area.label === 'אזורים');
  const rows = [
    { label: 'רמות', value: levels },
    ...(showArea ? [area] : []),
    { label: 'אופן לימוד', value: mode },
  ].filter((r) => r.value);
  const badges = [...(tutor.at_home ? ['אצלי בבית'] : []), ...(listedThisWeek ? [WEEK_OPEN_LABEL] : [])];
  if (rows.length === 0 && badges.length === 0) return null;
  return (
    <View style={styles.detailsCard}>
      <Text role="heading" aria-level={2} style={styles.sectionHeading}>
        פרטים
      </Text>
      {rows.map((row, i) => (
        <View key={row.label}>
          {i > 0 ? <View style={styles.hairline} /> : null}
          <DetailRow label={row.label} value={row.value} />
        </View>
      ))}
      {badges.length > 0 ? (
        <>
          {rows.length > 0 ? <View style={styles.hairline} /> : null}
          <View style={styles.detailRow}>
            <View style={styles.detailLabelCol} />
            <View style={styles.detailBadges}>
              {badges.map((label) => (
                <Badge key={label} label={label} tone="brand" clip={false} />
              ))}
            </View>
          </View>
        </>
      ) : null}
    </View>
  );
}

function HeroSkeleton({ shimmer, topInset }: { shimmer: SharedValue<number>; topInset: number }) {
  return (
    <BusyRegion label="טוענים את הפרופיל">
      <View
        style={[
          styles.heroInner,
          { paddingTop: topInset + BAR_HEIGHT + space.md, paddingBottom: radius.xl + space.md },
        ]}>
        <Skeleton shimmer={shimmer} onBrand style={styles.heroSkeletonAvatar} />
        <Skeleton shimmer={shimmer} onBrand style={styles.heroSkeletonName} />
        <View style={styles.heroChipRow}>
          <Skeleton shimmer={shimmer} onBrand style={styles.heroSkeletonChip} />
          <Skeleton shimmer={shimmer} onBrand style={styles.heroSkeletonChip} />
        </View>
        <Skeleton shimmer={shimmer} onBrand style={styles.heroSkeletonPrice} />
      </View>
    </BusyRegion>
  );
}

function ProfileBodySkeleton({ shimmer }: { shimmer: SharedValue<number> }) {
  return (
    <>
      <View style={styles.about}>
        <Skeleton shimmer={shimmer} style={styles.skeletonSectionTitle} />
        <Skeleton shimmer={shimmer} style={styles.skeletonBioLine} />
        <Skeleton shimmer={shimmer} style={styles.skeletonBioLineShort} />
      </View>
      <View style={styles.detailsCard}>
        <View style={{ paddingHorizontal: space.lg, paddingBottom: space.sm }}>
          <Skeleton shimmer={shimmer} style={styles.skeletonSectionTitle} />
        </View>
        {Array.from({ length: 3 }, (_, i) => (
          <View key={i}>
            {i > 0 ? <View style={styles.hairline} /> : null}
            <View style={styles.detailRow}>
              <View style={styles.detailLabelCol}>
                <Skeleton shimmer={shimmer} style={styles.skeletonDetailLabel} />
              </View>
              <Skeleton shimmer={shimmer} style={styles.skeletonDetailValue} />
            </View>
          </View>
        ))}
      </View>
      <View style={{ gap: space.sm }}>
        <Skeleton shimmer={shimmer} style={styles.skeletonSectionTitle} />
        <Skeleton shimmer={shimmer} style={styles.skeletonReview} />
        <Skeleton shimmer={shimmer} style={styles.skeletonReview} />
      </View>
    </>
  );
}

function CtaSkeleton({ shimmer, bottomInset }: { shimmer: SharedValue<number>; bottomInset: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.cta, { paddingBottom: bottomInset + space.md }]}
      pointerEvents="none">
      <Glass tone="light" style={StyleSheet.absoluteFill} />
      <View style={[styles.ctaButton, styles.ctaSkeletonButton]}>
        <View style={styles.ctaSkeletonCopy}>
          <Skeleton shimmer={shimmer} style={styles.skeletonCtaTitle} />
          <Skeleton shimmer={shimmer} style={styles.skeletonCtaSub} />
        </View>
        <Skeleton shimmer={shimmer} style={styles.skeletonCtaPrice} />
      </View>
    </View>
  );
}

function oneParam(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export default function TutorProfileScreen() {
  const params = useLocalSearchParams<{ id?: string; type?: string; slot?: string }>();
  const id = oneParam(params.id);
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  return (
    <TutorProfile
      key={`${userId ?? ''}:${id ?? ''}`}
      id={id}
      repeatType={oneParam(params.type)}
      repeatSlot={oneParam(params.slot)}
    />
  );
}

function BookingHint() {
  const { session, role, roleLoading, loading } = useAuth();
  if (loading || roleLoading) return null;
  if (!session) return <Text style={ui.muted}>כדי להזמין שיעור יש להתחבר.</Text>;
  if (role !== 'student') return <Text style={ui.muted}>הזמנת שיעורים זמינה לחשבונות תלמיד בלבד.</Text>;
  return null;
}

const COPY_FEEDBACK_MS = 2500;

function useWebHover(): [boolean, Pick<PressableProps, 'onHoverIn' | 'onHoverOut'>] {
  const [hover, setHover] = useState(false);
  if (Platform.OS !== 'web') return [false, {}];
  return [hover, { onHoverIn: () => setHover(true), onHoverOut: () => setHover(false) }];
}

function CopyLink({ tutorId }: { tutorId: string }) {
  const origin = usePublicOrigin() ?? '';
  const [copied, setCopied] = useState<boolean | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hovered, hoverHandlers] = useWebHover();

  function clearResetTimer() {
    if (resetTimer.current != null) {
      clearTimeout(resetTimer.current);
      resetTimer.current = null;
    }
  }

  useEffect(() => () => clearResetTimer(), []);

  async function copy() {
    clearResetTimer();
    setCopied(await copyText(tutorShareUrl(origin, publicBase(), tutorId)));
    resetTimer.current = setTimeout(() => {
      resetTimer.current = null;
      setCopied(null);
    }, COPY_FEEDBACK_MS);
  }
  const label =
    copied === true ? 'הקישור הועתק' : copied === false ? 'ההעתקה נכשלה' : 'העתקת קישור לעמוד';
  return (
    <View style={styles.copy}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="העתקת קישור לעמוד"
        onPress={copy}
        {...hoverHandlers}
        style={[styles.copyButton, hovered && styles.copyButtonHover]}>
        <View style={styles.copyRow}>
          {copied === true ? (
            <Icon name="checkmark" size={20} color={colors.primary} />
          ) : (
            <Icon name="link-outline" size={20} color={copied === false ? colors.danger : colors.primary} />
          )}
          <Text
            style={[styles.copyLabel, copied === false && styles.copyLabelError]}
            numberOfLines={1}>
            {label}
          </Text>
        </View>
      </PressableScale>
      {copied !== null ? (
        <Text accessibilityLiveRegion="polite" style={styles.copyLive}>
          {copied ? 'הקישור הועתק' : 'ההעתקה נכשלה'}
        </Text>
      ) : null}
    </View>
  );
}

type Loaded = { tutor: Tutor; calendar: Calendar; reviews: Review[] };

function TutorProfile({ id, repeatType, repeatSlot }: { id?: string; repeatType?: string; repeatSlot?: string }) {
  const [data, setData] = useState<Loaded | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [typeId, setTypeId] = useState<string | null>(null);
  const [repeatApplied, setRepeatApplied] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [ctaHovered, ctaHoverHandlers] = useWebHover();
  const { session, role, loading: authLoading } = useAuth();
  const [relationState, setRelationState] = useState<{
    userId: string;
    tutorId: string;
    relation: BlockCheck;
  } | null>(null);
  const [relationAttempt, setRelationAttempt] = useState(0);
  const [hiddenState, setHiddenState] = useState<{
    userId: string;
    tutorId: string;
    attempt: number;
    ids: ReadonlySet<string>;
  } | null>(null);
  const [reviewHideAttempt, setReviewHideAttempt] = useState(0);
  const [unblockBusy, setUnblockBusy] = useState(false);
  const [unblockError, setUnblockError] = useState<string | null>(null);

  const [expandOrigin] = useState(() => {
    if (!id) return null;
    const captured = peekExpandOrigin(id);
    clearExpandOrigin();
    return captured;
  });
  const reduce = useReducedMotion();
  const hasExpand = expandOrigin !== null;
  const { top, bottom } = useSafeAreaInsets();
  const shimmer = useShimmer();

  const initialFlight = useMemo(() => {
    if (!expandOrigin) return null;
    const dest = estimateHeroDest(top, Dimensions.get('window').width, expandOrigin.name.width);
    return {
      av: flightAvatar(expandOrigin.avatar, dest.avatar),
      nm: flightName(expandOrigin.name, dest.name),
    };
  }, [expandOrigin, top]);

  const expandProgress = useSharedValue(hasExpand ? 0 : 1);
  const stageReveal = useSharedValue(hasExpand ? 0 : 1);
  const nameAvDx = useSharedValue(initialFlight?.nm.dx ?? 0);
  const nameAvDy = useSharedValue(initialFlight?.nm.dy ?? 0);
  const nameScale = useSharedValue(initialFlight?.nm.scale ?? 1);
  const avatarDx = useSharedValue(initialFlight?.av.dx ?? 0);
  const avatarDy = useSharedValue(initialFlight?.av.dy ?? 0);
  const avatarScale = useSharedValue(initialFlight?.av.scale ?? 1);
  const fetchFade = useSharedValue(0);

  const avatarRef = useRef<ComponentRef<typeof View>>(null);
  const nameRef = useRef<ComponentRef<typeof View>>(null);
  const layoutSynced = useRef(!hasExpand);
  const expandStarted = useRef(!hasExpand);

  const scrollY = useSharedValue(0);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!id || !isUuid(id)) return null;
      // The calendar and reviews need only the id, so all three load together.
      const [tutor, calendar, reviews] = await Promise.all([getTutor(id), getCalendar(id), listReviews(id)]);
      return tutor ? { tutor, calendar, reviews } : null;
    })().then(
      (loaded) => {
        if (!active) return;
        setFailed(false);
        setData(loaded);
      },
      () => {
        if (!active) return;
        setFailed(true);
        setData(null);
      },
    );
    return () => {
      active = false;
    };
  }, [id, attempt]);

  const sessionId = session?.user.id ?? null;
  const relation: BlockCheck | 'loading' = (() => {
    if (!sessionId || !id || !isUuid(id)) return authLoading ? 'loading' : 'none';
    if (relationState?.userId === sessionId && relationState.tutorId === id) return relationState.relation;
    return 'loading';
  })();
  const hiddenReviewIds =
    sessionId && id && hiddenState?.userId === sessionId && hiddenState.tutorId === id && hiddenState.attempt === reviewHideAttempt
      ? hiddenState.ids
      : new Set<string>();

  useEffect(() => {
    if (authLoading || !sessionId || !id || !isUuid(id)) return;
    const tutorId = id;
    let active = true;
    // A failed check hides contact and booking until a retry succeeds.
    void settleBlockCheck(blockRelation(tutorId)).then(
      (next) => active && setRelationState({ userId: sessionId, tutorId, relation: next }),
    );
    return () => {
      active = false;
    };
  }, [authLoading, sessionId, id, relationAttempt]);

  useEffect(() => {
    if (!sessionId || !id || !isUuid(id)) return;
    const tutorId = id;
    const attempt = reviewHideAttempt;
    let active = true;
    listHiddenReviewIds(tutorId).then(
      (ids) => active && setHiddenState({ userId: sessionId, tutorId, attempt, ids: new Set(ids) }),
      () => active && setHiddenState({ userId: sessionId, tutorId, attempt, ids: new Set() }),
    );
    return () => {
      active = false;
    };
  }, [sessionId, id, reviewHideAttempt]);

  const listedThisWeek = useListedThisWeek(data?.tutor.status === 'approved' ? data.tutor.id : undefined);

  // "לקבוע שוב" opens the slot sheet once the profile and the block check are in.
  // Adjusted during render so a later close stays closed.
  if (repeatType && data && repeatApplied !== repeatType && relation !== 'loading' && !authLoading) {
    setRepeatApplied(repeatType);
    if (
      !data.tutor.is_demo &&
      data.tutor.status === 'approved' &&
      relation !== 'unknown' &&
      !forbidsContact(relation) &&
      data.calendar.lessonTypes.some((t) => t.id === repeatType)
    ) {
      setTypeId(repeatType);
      setBookingOpen(true);
    }
  }

  function retryLoad() {
    setFailed(false);
    setData(undefined);
    setAttempt((n) => n + 1);
  }

  async function unblock() {
    if (!id || !session) return;
    setUnblockBusy(true);
    setUnblockError(null);
    try {
      await unblockUser(id);
      const next = await blockRelation(id);
      setRelationState({ userId: session.user.id, tutorId: id, relation: next });
    } catch {
      setUnblockError('לא ניתן לבטל את החסימה. נסו שוב.');
    } finally {
      setUnblockBusy(false);
    }
  }

  async function removeReview(reviewId: string) {
    if (!id) return;
    setReviewError(null);
    try {
      await deleteReview(reviewId);
      const reviews = await listReviews(id);
      setData((d) => d && { ...d, reviews });
    } catch {
      setReviewError('מחיקת הביקורת נכשלה.');
    }
  }

  function trySyncHeroFlight(): boolean {
    if (!expandOrigin || layoutSynced.current) return false;
    const avatarRect = rectOf(avatarRef.current);
    const nameRect = rectOf(nameRef.current);
    if (!isRealRect(avatarRect) || !isRealRect(nameRect)) return false;
    layoutSynced.current = true;
    applyFlight(flightAvatar(expandOrigin.avatar, avatarRect), {
      dx: avatarDx,
      dy: avatarDy,
      scale: avatarScale,
    });
    applyFlight(flightName(expandOrigin.name, nameRect), {
      dx: nameAvDx,
      dy: nameAvDy,
      scale: nameScale,
    });
    return true;
  }

  function startExpandAnimation() {
    if (expandStarted.current) return;
    expandStarted.current = true;
    stageReveal.value = reduce ? 1 : withTiming(1, quick);
    runOnUI(animateExpandIn)(expandProgress, reduce);
  }

  useLayoutEffect(() => {
    if (!hasExpand || !expandOrigin) return;
    if (trySyncHeroFlight()) startExpandAnimation();
    // trySyncHeroFlight / startExpandAnimation read refs and shared values once per expand open.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional single-shot layout sync
  }, [hasExpand, expandOrigin, reduce, expandProgress, stageReveal, avatarDx, avatarDy, avatarScale, nameAvDx, nameAvDy, nameScale]);

  useLayoutEffect(() => {
    if (data !== undefined && data !== null) {
      fetchFade.value = reduce ? 1 : withTiming(1, crossfade);
    } else {
      fetchFade.value = 0;
    }
  }, [data, reduce, fetchFade]);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const finishBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);

  function onHeroPieceLayout() {
    if (trySyncHeroFlight()) startExpandAnimation();
  }

  const stageStyle = useAnimatedStyle(() => {
    const y = scrollY.value;
    const backdropOpacity = stageReveal.value;
    if (reduce) return { opacity: backdropOpacity };
    return {
      opacity: backdropOpacity,
      transform: [{ translateY: y > 0 ? y * PARALLAX : y / 2 }],
    };
  });
  const heroTitleStyle = useAnimatedStyle(() => {
    const y = Math.max(scrollY.value, 0);
    const opacity = interpolate(y, [0, COLLAPSE_DISTANCE * 0.85], [1, 0], Extrapolation.CLAMP);
    if (reduce) return { opacity };
    return {
      opacity,
      transform: [
        { translateY: y * PARALLAX * 0.5 },
        { scale: interpolate(y, [0, COLLAPSE_DISTANCE], [1, COLLAPSED_TITLE_SCALE], Extrapolation.CLAMP) },
      ],
    };
  });
  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [COLLAPSE_DISTANCE * 0.5, COLLAPSE_DISTANCE], [0, 1], Extrapolation.CLAMP),
  }));
  const compactNameStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [COLLAPSE_DISTANCE * 0.55, COLLAPSE_DISTANCE], [0, 1], Extrapolation.CLAMP),
  }));

  const avatarFlight = useAnimatedStyle(() => {
    const p = expandProgress.value;
    if (reduce) return { opacity: p };
    return {
      transform: [
        { translateX: avatarDx.value * (1 - p) },
        { translateY: avatarDy.value * (1 - p) },
        { scale: avatarScale.value + (1 - avatarScale.value) * p },
      ],
    };
  });
  const nameFlight = useAnimatedStyle(() => {
    const p = expandProgress.value;
    if (reduce) return { opacity: p };
    return {
      transformOrigin: p >= 1 ? 'center center' : 'right center',
      transform: [
        { translateX: nameAvDx.value * (1 - p) },
        { translateY: nameAvDy.value * (1 - p) },
        { scale: nameScale.value + (1 - nameScale.value) * p },
      ],
    };
  });
  const bodyFade = useAnimatedStyle(() => ({
    opacity: reduce
      ? expandProgress.value
      : interpolate(expandProgress.value, [0, 0.45, 1], [0, 0, 1], Extrapolation.CLAMP),
  }));
  const loadedFade = useAnimatedStyle(() => ({ opacity: fetchFade.value }));
  const heroExtraFade = useAnimatedStyle(() => ({
    opacity: reduce
      ? expandProgress.value
      : interpolate(expandProgress.value, [0.25, 0.75], [0, 1], Extrapolation.CLAMP),
  }));

  function goBack() {
    if (hasExpand) {
      const scrolled = scrollY.value > 0;
      runOnUI(animateExpandOut)(expandProgress, reduce || scrolled, finishBack);
      return;
    }
    finishBack();
  }

  if (data === null) {
    return (
      <View style={styles.screen}>
        <PageTitle title="הפרופיל לא נמצא" />
        <View style={[styles.topBar, { paddingTop: top, height: top + BAR_HEIGHT }]}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="חזרה"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={styles.back}>
            <BackChevron color={colors.onPrimary} />
          </PressableScale>
        </View>
        <View style={[ui.screen, { paddingTop: top + BAR_HEIGHT }]}>
          {failed ? (
            <ErrorState message="לא הצלחנו לטעון את פרופיל המורה" onRetry={retryLoad} />
          ) : (
            <EmptyState title="לא מצאנו את המורה." />
          )}
        </View>
      </View>
    );
  }

  if (data && hidesFromLists(relation === 'loading' ? 'none' : relation)) {
    return (
      <View style={styles.screen}>
        <PageTitle title={BLOCKED_PROFILE_TITLE} />
        <View style={[styles.topBar, { paddingTop: top, height: top + BAR_HEIGHT }]}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="חזרה"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={styles.back}>
            <BackChevron color={colors.onPrimary} />
          </PressableScale>
        </View>
        <View style={[ui.screen, { paddingTop: top + BAR_HEIGHT, gap: space.md }]}>
          <EmptyState title={BLOCKED_PROFILE_TITLE} hint={data.tutor.display_name} />
          {unblockError ? <Text style={ui.error}>{unblockError}</Text> : null}
          <Button title="ביטול חסימה" onPress={() => void unblock()} busy={unblockBusy} />
          <ContentActions
            report={{ targetType: 'tutor', targetId: data.tutor.id }}
            returnTo={`/tutor?id=${data.tutor.id}`}
          />
        </View>
      </View>
    );
  }

  const loading = data === undefined;
  const heroTutor = data?.tutor ?? expandOrigin?.tutor ?? null;
  const displayName = heroTutor?.display_name ?? '';
  const heroPriceLabel =
    heroTutor?.price_ils !== null && heroTutor?.price_ils !== undefined ? formatPrice(heroTutor.price_ils) : null;

  const calendar = data?.calendar;
  const lessonType = calendar?.lessonTypes.find((t) => t.id === typeId) ?? calendar?.lessonTypes[0];
  const isDemo = data?.tutor.is_demo ?? false;
  const contactForbidden = relation !== 'loading' && forbidsContact(relation);
  const canBook = data
    ? data.tutor.status === 'approved' && !isDemo && !!lessonType && relation !== 'loading' && !contactForbidden
    : false;
  const showContact = relation !== 'loading' && !contactForbidden;
  const ownProfile = !!session && session.user.id === data?.tutor.id;
  const priceLabel = data && data.tutor.price_ils !== null ? formatPrice(data.tutor.price_ils) : null;
  const terms = tutorTerms(heroTutor?.subjects ?? []);
  return (
    <View style={styles.screen}>
      <PageTitle title={displayName || 'פרופיל מורה'} />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        style={Platform.OS === 'web' ? (webScrollHide as object) : undefined}
        contentContainerStyle={{ paddingBottom: bottom + SCROLL_BOTTOM_PAD }}>
        <View style={[styles.hero, { height: HERO_HEIGHT + top }]}>
          <Animated.View style={[styles.stage, stageStyle]} />
          {heroTutor ? (
            <View
              style={[
                styles.heroInner,
                { paddingTop: top + BAR_HEIGHT + space.md, paddingBottom: radius.xl + space.md },
              ]}>
              <View
                ref={avatarRef}
                onLayout={onHeroPieceLayout}
                collapsable={false}
                style={styles.heroAvatarSlot}>
                <Animated.View style={[styles.heroFlightAvatar, avatarFlight]}>
                  <Avatar name={heroTutor.display_name} uri={heroTutor.photo_url} seed={heroTutor.id} size={HERO_AVATAR} />
                </Animated.View>
              </View>
              <Animated.View style={heroTitleStyle}>
                <View
                  ref={nameRef}
                  style={styles.heroNameWrap}
                  collapsable={false}
                  onLayout={onHeroPieceLayout}>
                  <Animated.View style={nameFlight}>
                    <Text role="heading" style={styles.heroName}>
                      {displayName}
                    </Text>
                  </Animated.View>
                </View>
                <Animated.View style={heroExtraFade}>
                  {heroTutor.is_demo ? (
                    <View style={styles.heroDemo}>
                      <Badge label={DEMO_TUTOR_LABEL} tone="notice" clip={false} />
                    </View>
                  ) : null}
                  <HeroSubjects tutor={heroTutor} />
                  {heroPriceLabel ? (
                    <View style={styles.heroPriceCol}>
                      {heroTutor.price_ils ? <Text style={styles.heroPriceCaption}>החל מ-</Text> : null}
                      <Text style={styles.heroPrice}>{heroPriceLabel}</Text>
                    </View>
                  ) : null}
                </Animated.View>
              </Animated.View>
            </View>
          ) : (
            <HeroSkeleton shimmer={shimmer} topInset={top} />
          )}
        </View>

        <Animated.View style={[styles.body, bodyFade]}>
          {loading || (relation === 'loading' && !!sessionId) ? <ProfileBodySkeleton shimmer={shimmer} /> : null}
          {data && !(relation === 'loading' && sessionId) ? (
            <Animated.View style={[styles.loadedBody, loadedFade]} pointerEvents={loading ? 'none' : 'auto'}>
              {data.tutor.bio ? (
                <View style={styles.about}>
                  <Text role="heading" aria-level={2} style={styles.sectionHeading}>
                    אודות
                  </Text>
                  <Text style={styles.bioText}>{data.tutor.bio}</Text>
                </View>
              ) : null}
              {data.calendar.lessonTypes.length > 0 ? (
                <Services
                  types={data.calendar.lessonTypes}
                  canBook={canBook}
                  onBook={(id) => {
                    setTypeId(id);
                    setBookingOpen(true);
                  }}
                />
              ) : null}
              <ProfileDetails tutor={data.tutor} listedThisWeek={listedThisWeek} />
              <View style={styles.contactGroup}>
                {showContact ? <ContactBlock contact={data.tutor} /> : null}
                {relation === 'unknown' ? (
                  <ErrorState message={BLOCK_CHECK_FAILED_MESSAGE} onRetry={() => setRelationAttempt((n) => n + 1)} />
                ) : contactForbidden ? (
                  <Text style={ui.muted}>{CONTACT_FORBIDDEN_MESSAGE}</Text>
                ) : null}
                <CopyLink tutorId={data.tutor.id} />
                {ownProfile ? null : (
                  <ContentActions
                    report={{ targetType: 'tutor', targetId: data.tutor.id }}
                    block={{ kind: 'user', userId: data.tutor.id, label: data.tutor.display_name }}
                    returnTo={`/tutor?id=${data.tutor.id}`}
                    onBlocked={() => {
                      if (!session) return;
                      setRelationState({
                        userId: session.user.id,
                        tutorId: data.tutor.id,
                        relation: 'blocked',
                      });
                    }}
                  />
                )}
              </View>
              {data.tutor.status !== 'approved' ? (
                <Text style={ui.muted}>הפרופיל ממתין לאישור מנהל ואינו מוצג לציבור.</Text>
              ) : null}
              {reviewError ? <Text style={ui.error}>{reviewError}</Text> : null}
              <ReviewList
                reviews={data.reviews.filter((review) => !hiddenReviewIds.has(review.id))}
                onDelete={role === 'admin' ? removeReview : undefined}
                returnTo={`/tutor?id=${data.tutor.id}`}
                onAuthorBlocked={() => setReviewHideAttempt((n) => n + 1)}
              />
              {data.tutor.status === 'approved' ? <TutorFavoriteButton tutorId={data.tutor.id} /> : null}
            </Animated.View>
          ) : null}
        </Animated.View>
      </Animated.ScrollView>

      <View style={[styles.topBar, { paddingTop: top, height: top + BAR_HEIGHT }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, barStyle]} pointerEvents="none">
          <Glass tone="deep" style={StyleSheet.absoluteFill} />
        </Animated.View>
        <View style={styles.barRow}>
          <PressableScale accessibilityRole="button" accessibilityLabel="חזרה" onPress={goBack} style={styles.back}>
            <BackChevron color={colors.onPrimary} />
          </PressableScale>
          <Animated.Text style={[styles.compactName, compactNameStyle]} numberOfLines={1}>
            {displayName}
          </Animated.Text>
          {/* Over the hero and still there once it collapses; only listed
              tutors can be saved (FavoriteButton hides itself for tutors). */}
          <View style={styles.barActions}>
            {data?.tutor.status === 'approved' ? <FavoriteButton tutorId={data.tutor.id} tone="brand" /> : null}
          </View>
        </View>
      </View>

      {loading ? <CtaSkeleton shimmer={shimmer} bottomInset={bottom} /> : null}
      {!loading && isDemo && data?.tutor.status === 'approved' ? (
        <View style={[styles.cta, { paddingBottom: bottom + space.md }]}>
          <Glass tone="light" style={StyleSheet.absoluteFill} />
          <View
            accessible
            accessibilityLabel={`${DEMO_TUTOR_LABEL}. ${DEMO_TUTOR_NOTE}`}
            style={[styles.ctaButton, styles.ctaDemo]}>
            <Icon name="school-outline" size={24} color={colors.muted} />
            <View style={styles.ctaDemoCopy}>
              <Text style={styles.ctaDemoTitle}>{DEMO_TUTOR_LABEL}</Text>
              <Text style={styles.ctaDemoSub}>{DEMO_TUTOR_NOTE}</Text>
            </View>
          </View>
        </View>
      ) : null}
      {!loading && canBook && priceLabel ? (
        <View style={[styles.cta, { paddingBottom: bottom + space.md }]}>
          <Glass tone="light" style={StyleSheet.absoluteFill} />
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`הזמנת ${terms.session}, ${priceLabel}`}
            onPress={() => setBookingOpen(true)}
            {...ctaHoverHandlers}
            style={[styles.ctaButton, ctaHovered && styles.ctaButtonHover]}>
            <View>
              <Text style={styles.ctaTitle}>הזמנת {terms.session}</Text>
              <Text style={styles.ctaSub}>בחירת סוג {terms.session} ומועד</Text>
            </View>
            <View style={styles.ctaPriceCol}>
              {data?.tutor.price_ils ? <Text style={styles.ctaPriceCaption}>החל מ-</Text> : null}
              <Text style={styles.ctaPrice}>{priceLabel}</Text>
            </View>
          </PressableScale>
        </View>
      ) : null}

      {data ? (
        <BottomSheet open={bookingOpen} onClose={() => setBookingOpen(false)} title="בחירת מועד" tall>
          {!lessonType ? (
            <EmptyState title="עדיין לא הוגדרו סוגי שיעורים אצל המורה." />
          ) : (
            <>
              <ChoiceRow label={`סוג ${terms.session}`}>
                {data.calendar.lessonTypes.map((t) => (
                  <Chip
                    key={t.id}
                    kind="radio"
                    label={`${t.name} · ${t.minutes} דק׳ · ${formatPrice(t.price_ils)}`}
                    selected={t.id === lessonType.id}
                    onPress={() => setTypeId(t.id)}
                  />
                ))}
              </ChoiceRow>
              <BookingHint />
              <SlotPicker
                tutorId={data.tutor.id}
                settings={data.tutor}
                lessonType={lessonType}
                rules={data.calendar.rules}
                timeOff={data.calendar.timeOff}
                preferStart={repeatSlot}
                onSelect={(start) => {
                  setBookingOpen(false);
                  router.push({ pathname: '/book', params: { type: lessonType.id, start } });
                }}
              />
              <Text style={ui.muted}>
                {data.tutor.auto_confirm ? 'השיעור נקבע מיד עם ההזמנה.' : 'כל הזמנה נשלחת למורה לאישור.'}{' '}
                {cancelAllowedPhrase(data.tutor.cancel_window_hours)}
              </Text>
            </>
          )}
        </BottomSheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  hero: { overflow: 'hidden', backgroundColor: colors.background },
  stage: { ...StyleSheet.absoluteFill, backgroundColor: colors.brandDeep, backgroundImage: heroGradient },
  heroInner: { alignItems: 'center', paddingHorizontal: space.lg, gap: space.sm, transformOrigin: 'center top' },
  heroAvatarSlot: { width: HERO_AVATAR, height: HERO_AVATAR },
  heroFlightAvatar: { transformOrigin: 'center center' },
  heroNameWrap: { alignSelf: 'center', maxWidth: '100%' },
  heroName: { ...type.title, color: colors.onPrimary, textAlign: 'center' },
  heroChipRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    justifyContent: 'center',
    gap: space.sm,
    maxWidth: '100%',
    marginTop: space.xs,
  },
  body: {
    ...ui.screen,
    marginTop: -radius.xl,
    paddingTop: space.xl,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.background,
    gap: space.xl,
    minHeight: 480,
  },
  about: { gap: space.sm },
  sectionHeading: { ...type.label, color: colors.muted },
  bioText: { ...type.body, color: colors.text },
  detailsCard: { ...ui.card, gap: 0, paddingVertical: space.md },
  hairline: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: space.lg },
  services: { gap: space.sm },
  servicesCard: { ...ui.card, gap: 0, paddingVertical: space.xs },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm + 2,
  },
  serviceText: { flex: 1, gap: 2 },
  serviceName: { ...type.body, fontWeight: fonts.medium, color: colors.text },
  serviceBook: {
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceBookLabel: { ...type.small, fontWeight: fonts.bold, color: colors.primary },
  detailBadges: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  // Fixed column wide enough for the longest label ("אופן לימוד"), so every value starts at the same x.
  detailLabelCol: { width: DETAIL_LABEL_WIDTH, flexShrink: 0 },
  // The value's line height, so the label sits on the value's first line.
  detailLabel: {
    ...type.caption,
    lineHeight: type.small.lineHeight,
    color: colors.muted,
    width: DETAIL_LABEL_WIDTH,
    flexShrink: 0,
    textAlign: 'right',
  },
  detailValue: { ...type.small, color: colors.text, flex: 1, textAlign: 'right' },
  loadedBody: { gap: space.xl },
  heroPriceCol: { alignItems: 'center', marginTop: space.xs, gap: 2 },
  heroPriceCaption: { ...type.caption, color: colors.onBrandMuted },
  heroPrice: { ...type.price, color: colors.onPrimary },
  heroSkeletonAvatar: { width: HERO_AVATAR, height: HERO_AVATAR, borderRadius: HERO_AVATAR / 2 },
  heroSkeletonName: { width: '50%', height: 28, borderRadius: radius.sm },
  heroSkeletonChip: { width: 72, height: 24, borderRadius: radius.pill },
  heroSkeletonPrice: { width: 88, height: 32, borderRadius: radius.md, marginTop: space.xs },
  skeletonSectionTitle: { width: 72, height: 14 },
  skeletonBioLine: { width: '100%', height: 14 },
  skeletonBioLineShort: { width: '72%', height: 14 },
  skeletonDetailLabel: { width: 56, height: 12, marginVertical: 4 },
  skeletonDetailValue: { flex: 1, height: 14, maxWidth: '70%', marginVertical: 3 },
  skeletonReview: { width: '100%', height: 72, borderRadius: radius.lg },
  ctaSkeletonButton: { backgroundColor: colors.background },
  ctaSkeletonCopy: { flex: 1, gap: space.xs },
  skeletonCtaTitle: { width: 120, height: 18 },
  skeletonCtaSub: { width: 160, height: 12 },
  skeletonCtaPrice: { width: 56, height: 36, borderRadius: radius.md },
  contactGroup: { gap: space.sm, width: '100%' },
  copy: { gap: space.xs, width: '100%' },
  copyButton: {
    alignSelf: 'stretch',
    minHeight: 44,
    paddingHorizontal: space.xl - 4,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyButtonHover: { backgroundColor: colors.primaryTintHover },
  copyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    alignSelf: 'stretch',
  },
  copyLabel: { ...type.body, color: colors.primary, fontWeight: fonts.bold },
  copyLabelError: { color: colors.danger },
  copyLive: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0 },
  barRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    gap: space.sm,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.onBrandFill,
    borderWidth: 1,
    borderColor: colors.onBrandBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // minWidth keeps the 44px slot the menu button used, so the name stays centered.
  barActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space.xs, minWidth: 44 },
  compactName: { ...type.label, flex: 1, color: colors.onPrimary, textAlign: 'center', opacity: 0 },
  cta: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    boxShadow: shadow.float,
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
    borderWidth: 0,
    maxWidth: 640,
    alignSelf: 'center',
    width: '100%',
    boxShadow: shadow.lifted,
  },
  ctaButtonHover: { backgroundColor: colors.primaryHover },
  ctaDemo: {
    justifyContent: 'flex-start',
    gap: space.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    boxShadow: 'none',
  },
  ctaDemoCopy: { flex: 1, alignItems: 'flex-start' },
  ctaDemoTitle: { ...type.heading, color: colors.text },
  ctaDemoSub: { ...type.small, color: colors.muted, textAlign: 'right' },
  heroDemo: { alignItems: 'center', marginTop: space.xs },
  ctaTitle: { ...type.heading, color: colors.onPrimary },
  ctaSub: { ...type.caption, color: colors.onBrandMuted },
  ctaPriceCol: { alignItems: 'flex-end' },
  ctaPriceCaption: { ...type.caption, color: colors.onBrandMuted },
  ctaPrice: { ...type.price, color: colors.onPrimary },
});
