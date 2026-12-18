import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Image, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import {
  ANY_TIME,
  ANYWHERE,
  clearedQuery,
  dayLabel,
  FilterSheet,
  priceLabel,
  WEEK_LABEL,
  withDomain,
  type BrowseQuery,
} from '@/components/FilterSheet';
import { AnimatedCount } from '@/components/AnimatedCount';
import { AmbientBackground } from '@/components/AmbientBackground';
import { Glass } from '@/components/Glass';
import { Icon } from '@/components/Icon';
import { PARALLAX } from '@/components/motion';
import { PageTitle } from '@/components/PageTitle';
import { PressableScale } from '@/components/PressableScale';
import { BusyRegion, EmptyState, ErrorState } from '@/components/States';
import { SortSheet } from '@/components/SortSheet';
import { slop, TouchSlop } from '@/components/TouchSlop';
import { TutorCard, TutorCardSkeleton } from '@/components/TutorCard';
import { AutoHideNotice } from '@/components/AutoHideNotice';
import { Banner } from '@/components/Section';
import { colors, fonts, heroGradient, radius, shadow, space, type, ui } from '@/components/theme';
import { availableOn, availableThisWeek, createTutorAlert, fetchLocalities, listApprovedTutors, listBlockedIds, listTutorStats } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { browseLoginNext } from '@/lib/nav';
import { excludeBlocked } from '@/lib/moderation';
import {
  ALERT_ERROR_MESSAGE,
  ALERT_LIMIT_MESSAGE,
  ALERT_SAVED_MESSAGE,
  browseQueryToAlertPayload,
  hasStorableAlertPayload,
  newTutorAlertCopy,
} from '@/lib/tutorAlerts';
import { nextCountSnapshot, type CountSnapshot } from '@/lib/countMotion';
import {
  bagrutUnitFilterChipLabel,
  bidiPlaceName,
  browseRole,
  countLabel,
  DOMAINS,
  formatModeParam,
  GENDER_LABELS,
  localityMatch,
  applyRememberedFilters,
  parseDomain,
  sortToApply,
  parseModeParam,
  pickSummary,
  selectedModes,
  teachingModesSummary,
  pruneBagrutUnits,
  SORT_LABELS,
  sortTutors,
  toggleBagrutUnit,
  toggleFilter,
  type Locality,
  type Tutor,
  type TutorSort,
  type TutorStats,
} from '@/lib/domain';
import { heroChromeHeight, heroCollapseDistance } from '@/lib/homeHero';
import { pullRefreshesSearch, searchResultOnFailure } from '@/lib/searchRefresh';
import { loadSearchFilters, saveSearchFilters } from '@/lib/searchMemory';
import { loadStudentLocality, saveStudentLocality } from '@/lib/studentLocality';
import { useToday } from '@/lib/useToday';

const NO_BLOCKS: ReadonlySet<string> = new Set();

function touchListY(list: readonly { pageY?: number; clientY?: number }[] | undefined): number | null {
  const point = list?.[0];
  if (!point) return null;
  if (typeof point.pageY === 'number') return point.pageY;
  return typeof point.clientY === 'number' ? point.clientY : null;
}

const logo = require('@/assets/images/logo.webp');

const BAR_HEIGHT = 60;
const SEARCH_PILL = 60;
// Gap under the bar, matching the column's horizontal padding.
const HERO_PAD = space.lg;
// Band under the pill. The sheet covers radius.xl of it; a short lip stays visible.
const HERO_BELOW_PILL = radius.xl + space.lg;
const HERO_HEIGHT = heroChromeHeight(BAR_HEIGHT, HERO_PAD, SEARCH_PILL, HERO_BELOW_PILL);
// The pill fades out over the distance it takes to slide under the fixed bar.
const COLLAPSE_DISTANCE = heroCollapseDistance(HERO_PAD, SEARCH_PILL);
const SKELETON_CARDS = 4;
const webScrollHide = { scrollbarWidth: 'none' };

// The hero pill row and the compact bar buttons duplicate each other; the one
// faded out is also hidden from screen readers (its buttons also leave the tab order).
const hiddenFromAT = (hidden: boolean) =>
  hidden
    ? ({ 'aria-hidden': true, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const)
    : {};

// Up/down chevrons: distinct from the search magnifier.
function SortGlyph({ onBrand }: { onBrand?: boolean }) {
  const stroke = onBrand ? colors.onPrimary : colors.text;
  return (
    <View style={styles.sortGlyph}>
      <View style={[styles.sortChevUp, { borderBottomColor: stroke }]} />
      <View style={styles.sortChevGap} />
      <View style={[styles.sortChevDown, { borderTopColor: stroke }]} />
    </View>
  );
}

function SortButton({ onPress, onBrand, hidden }: { onPress: () => void; onBrand?: boolean; hidden: boolean }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="מיון"
      focusable={!hidden}
      onPress={onPress}
      style={[styles.round, onBrand ? styles.roundOnBrand : styles.roundOnPill]}>
      <SortGlyph onBrand={onBrand} />
    </PressableScale>
  );
}

// The search magnifier: the icon font glyph, which RTL layout cannot shift or skew.
function LensGlyph({ onBrand }: { onBrand?: boolean }) {
  return <Icon name="search" size={20} color={onBrand ? colors.onPrimary : colors.text} />;
}

// The number of applied filters; nothing when none is applied.
function CountBadge({ count, onBrand, onPill }: { count: number; onBrand?: boolean; onPill?: boolean }) {
  if (count <= 0) return null;
  const pos = onPill ? styles.countOnPill : styles.countOnBrand;
  return (
    <View style={[styles.count, pos]}>
      <Text style={styles.countText}>{count}</Text>
    </View>
  );
}

// Round search button of the compact bar: stands in for the hero pill once it scrolls away.
function SearchButton({ count, onPress, hidden }: { count: number; onPress: () => void; hidden: boolean }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `חיפוש וסינון, ${count} פעילים` : 'חיפוש וסינון'}
      focusable={!hidden}
      onPress={onPress}
      style={[styles.round, styles.roundOnBrand]}>
      <LensGlyph onBrand />
      <CountBadge count={count} onBrand />
    </PressableScale>
  );
}

// Airbnb-style summary of the whole query; opens the search and filter sheet.
function SummaryPill({
  query,
  place,
  today,
  count,
  onPress,
  hidden,
}: {
  query: BrowseQuery;
  place: string | null;
  today: string | null;
  count: number;
  onPress: () => void;
  hidden: boolean;
}) {
  const what = query.subjects ? pickSummary(query.subjects) : (query.domain ? DOMAINS[query.domain] : 'כל המקצועות');
  const where = query.locality === undefined ? ANYWHERE : (place ?? 'היישוב שלי');
  const when = query.day ? dayLabel(query.day, today) : query.week ? WEEK_LABEL : ANY_TIME;
  const active = count > 0 ? `, ${count} מסננים פעילים` : '';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`חיפוש בעלי מקצוע: ${what}, ${where}, ${when}${active}`}
      accessibilityHint="פתיחת החיפוש והסינון"
      focusable={!hidden}
      onPress={onPress}
      style={styles.pill}>
      <LensGlyph />
      <CountBadge count={count} onPill />
      <View style={styles.pillText}>
        <Text style={styles.pillWhat} numberOfLines={1}>
          {what}
        </Text>
        <Text style={styles.pillRest} numberOfLines={1}>
          {bidiPlaceName(where)} · {when}
        </Text>
      </View>
    </PressableScale>
  );
}

// An applied filter; tap to remove it.
function AppliedChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`הסרת הסינון ${label}`}
      onPress={onRemove}
      hitSlop={slop(6)}
      style={({ pressed }) => [styles.applied, pressed && styles.appliedPressed]}>
      <Text style={styles.appliedLabel}>{label}</Text>
      <Text style={styles.appliedX}>✕</Text>
      <TouchSlop v={6} />
    </Pressable>
  );
}

export default function Browse() {
  const { deleted, c, mode: modeParam } = useLocalSearchParams<{ deleted?: string; c?: string; mode?: string | string[] }>();
  const [query, setQueryState] = useState<BrowseQuery>({});
  // Set when a query change is about to write `mode` into the URL, so the
  // param echo does not apply the same value again. The flag distinguishes a
  // cleared mode (undefined) from "nothing waiting".
  const modeEchoOn = useRef(false);
  const modeEcho = useRef<string | undefined>(undefined);
  const pendingModeParam = useRef<{ key: string | undefined } | null>(null);
  const modeParamKey = formatModeParam(parseModeParam(modeParam)) ?? '';
  const setQuery: typeof setQueryState = useCallback((action) => {
    setQueryState((prev) => {
      const next = typeof action === 'function' ? action(prev) : action;
      if (next === prev) return prev;
      const prevKey = formatModeParam(prev.mode);
      const nextKey = formatModeParam(next.mode);
      if (prevKey !== nextKey) pendingModeParam.current = { key: nextKey };
      return next;
    });
  }, []);
  // /?c=fitness opens on that category (links in ads and shares). Applied in an
  // effect: query params are not known to the static render.
  // The ref survives StrictMode re-runs, so each link value applies once.
  const linkDomain = parseDomain(c);
  const appliedLink = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!linkDomain || appliedLink.current === linkDomain) return;
    appliedLink.current = linkDomain;
    setQuery((q) => withDomain(q, linkDomain));
  }, [linkDomain, setQuery]);
  // `?mode=online` and `?mode=online,at_home` open with that location filter.
  // Applied after paint: the static render does not know the query string.
  useEffect(() => {
    const key = modeParamKey || undefined;
    if (modeEchoOn.current && modeEcho.current === key) {
      modeEchoOn.current = false;
      return;
    }
    const parsed = parseModeParam(modeParamKey);
    setQueryState((q) => (formatModeParam(q.mode) === key ? q : { ...q, mode: parsed }));
  }, [modeParamKey]);
  useEffect(() => {
    const pending = pendingModeParam.current;
    if (!pending) return;
    pendingModeParam.current = null;
    const urlKey = modeParamKey || undefined;
    if (urlKey === pending.key) return;
    modeEchoOn.current = true;
    modeEcho.current = pending.key;
    router.setParams({ mode: pending.key });
  }, [query.mode, modeParamKey]);
  // Dates depend on the current day, so they appear only after hydration.
  const today = useToday();
  // Results are tagged with the query they answer; anything else counts as loading.
  const [result, setResult] = useState<{
    query: BrowseQuery;
    tutors?: Tutor[];
    stats?: Map<string, TutorStats>;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Bumped when search is opened again, the app returns to the foreground, or
  // the list is pulled down. The tab stays mounted, so the query alone does not.
  const [reloadId, setReloadId] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const reload = useCallback(() => setReloadId((n) => n + 1), []);
  const refresh = useCallback(() => {
    setRefreshing(true);
    setReloadId((n) => n + 1);
  }, []);
  const pullStart = useRef<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  useEffect(() => {
    let prev = AppState.currentState;
    const sub = AppState.addEventListener('change', (next) => {
      const returned = prev !== 'active' && next === 'active';
      prev = next;
      if (returned) reload();
    });
    return () => sub.remove();
  }, [reload]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [sort, setSort] = useState<TutorSort>('recommended');
  // The remembered locality is read before the first search, so it does not
  // run once without it.
  const [ready, setReady] = useState(false);
  const [localities, setLocalities] = useState<Locality[] | null>(null);
  const { session, loading: authLoading, role } = useAuth();
  // ids is null when the blocked list failed to load: the list then shows an error, not unfiltered rows.
  const [blockState, setBlockState] = useState<{ userId: string; ids: ReadonlySet<string> | null } | null>(null);
  const [blockAttempt, setBlockAttempt] = useState(0);
  const [alertBusy, setAlertBusy] = useState(false);
  const [alertBanner, setAlertBanner] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [storedId, stored] = await Promise.all([loadStudentLocality(), loadSearchFilters()]);
      let id = storedId;
      if (id !== null) {
        // A remembered id that is no longer in the list is forgotten.
        const all = await fetchLocalities().catch(() => null);
        if (all && !all.some((l) => l.id === id)) {
          void saveStudentLocality(null);
          id = null;
        }
        if (all && active) setLocalities(all);
      }
      if (!active) return;
      setQuery((q) => {
        const withLocality = id !== null && q.locality === undefined ? { ...q, locality: id } : q;
        // A category or location from the link (?c=, ?mode=) wins over the same remembered field.
        return applyRememberedFilters(withLocality, stored.filters);
      });
      setSort(sortToApply(stored.sort, id !== null));
      setReady(true);
    })();
    return () => {
      active = false;
    };
  }, [setQuery]);

  // The filters are remembered for the next visit, once the remembered ones are applied.
  useEffect(() => {
    if (ready) void saveSearchFilters(query, sort);
  }, [ready, query, sort]);

  // Names and coordinates for the chosen locality and the cards' distances.
  const wantLocalities = query.locality !== undefined && localities === null;
  useEffect(() => {
    if (!wantLocalities) return;
    let active = true;
    fetchLocalities().then(
      (all) => active && setLocalities(all),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [wantLocalities]);
  const byId = useMemo(() => new Map((localities ?? []).map((l) => [l.id, l])), [localities]);
  const studentLocality = query.locality !== undefined ? (byId.get(query.locality) ?? null) : null;

  const current = result?.query === query ? result : null;
  const loadedTutors = current?.tutors ?? null;
  const sessionId = session?.user.id ?? null;
  const blocksReady = !authLoading && (sessionId === null || blockState?.userId === sessionId);
  const blockedIds = sessionId && blockState?.userId === sessionId ? blockState.ids : NO_BLOCKS;
  const blocksFailed = blocksReady && blockedIds === null;
  const error = (current && !loadedTutors) || blocksFailed ? 'לא הצלחנו לטעון את רשימת בעלי המקצוע' : null;
  const tutors = useMemo(
    () => (loadedTutors === null || !blocksReady || blockedIds === null ? null : excludeBlocked(loadedTutors, blockedIds)),
    [loadedTutors, blocksReady, blockedIds],
  );

  useEffect(() => {
    if (authLoading || !sessionId) return;
    let active = true;
    listBlockedIds().then(
      (ids) => active && setBlockState({ userId: sessionId, ids: new Set(ids) }),
      () => active && setBlockState({ userId: sessionId, ids: null }),
    );
    return () => {
      active = false;
    };
  }, [authLoading, sessionId, reloadId, blockAttempt]);

  // Refetches after a short pause whenever the query changes, the screen is
  // opened again, or the list is pulled to refresh. A superseded request's
  // result is discarded. A failed reload keeps the list already on screen.
  // The sheet's live count reads the same result.
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => {
      // Week availability is only needed to filter the list. The preview card
      // does not badge it; the profile asks on its own.
      const tutorsP = query.day
        ? availableOn(query.day, signal).then((list) => listApprovedTutors(query, signal, list))
        : query.week
          ? availableThisWeek(signal).then((list) => listApprovedTutors(query, signal, list))
          : listApprovedTutors(query, signal);
      Promise.all([tutorsP, listTutorStats()])
        .then(([list, stats]) => {
          if (signal.aborted) return;
          setResult({
            query,
            tutors: list,
            stats: new Map(stats.map((s) => [s.tutor_id, s])),
          });
        })
        .catch(() => {
          if (!signal.aborted) setResult((prev) => searchResultOnFailure(prev, query));
        })
        .finally(() => {
          if (!signal.aborted) setRefreshing(false);
        });
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, attempt, ready, reloadId]);

  const set = <K extends keyof BrowseQuery>(key: K, v: BrowseQuery[K]) =>
    setQuery((q) => (Object.is(q[key], v) ? q : { ...q, [key]: v }));
  const toggle = (key: 'subjects' | 'levels', v: string) =>
    setQuery((q) => {
      const next = { ...q, [key]: toggleFilter(q[key], v) };
      return { ...next, units: pruneBagrutUnits(q.units, next.subjects ?? [], next.levels ?? []) };
    });
  const toggleUnit = (token: string) =>
    setQuery((q) => ({ ...q, units: toggleBagrutUnit(q.units, token) }));
  const setLocality = (id: number | undefined) => {
    set('locality', id);
    if (id === undefined) setSort((s) => (s === 'nearest' ? 'recommended' : s));
    void saveStudentLocality(id ?? null);
  };
  const pickLocality = (l: Locality) => setLocality(l.id);
  const clearLocality = () => setLocality(undefined);
  const clearAll = () => setQuery(clearedQuery(query));
  const terms = browseRole(query.domain);
  const incomingCount: CountSnapshot | null =
    tutors && tutors.length > 0
      ? {
          count: tutors.length,
          text: countLabel(tutors.length, `נמצא ${terms.pro} אחד`, `נמצאו # ${terms.pros}`),
        }
      : null;
  // Keep the last count through a reload so it can tick to the next one.
  // An empty result clears it; the empty state takes the row's place.
  // A failed query with nothing on screen must not keep the previous total.
  const clearCount = (tutors !== null && tutors.length === 0) || (error !== null && tutors === null);
  const [countSnapshot, setCountSnapshot] = useState<CountSnapshot | null>(incomingCount);
  const shownCount = nextCountSnapshot(countSnapshot, incomingCount, clearCount);
  if (shownCount?.count !== countSnapshot?.count || shownCount?.text !== countSnapshot?.text) {
    setCountSnapshot(shownCount);
  }
  const storableAlert = hasStorableAlertPayload(query);
  const alertCopy = tutors
    ? newTutorAlertCopy({
        bookable: tutors.filter((t) => !t.is_demo).length,
        demos: tutors.filter((t) => t.is_demo).length,
        pro: terms.pro,
      })
    : `לעדכן כשמצטרף ${terms.pro} שמתאים לחיפוש?`;
  const clearEverything = () => {
    if (query.locality !== undefined) void saveStudentLocality(null);
    setQuery({});
    setSort('recommended');
  };
  const retry = () => {
    setResult(null);
    setAttempt((n) => n + 1);
    if (blocksFailed) setBlockAttempt((n) => n + 1);
  };
  const openSheet = () => setSheetOpen(true);
  const openSort = () => setSortOpen(true);
  const saveAlert = async () => {
    if (!session) {
      router.push({ pathname: '/login', params: { next: browseLoginNext(c, modeParam) } });
      return;
    }
    setAlertBanner(null);
    setAlertBusy(true);
    try {
      await createTutorAlert(browseQueryToAlertPayload(query));
      setAlertBanner({ tone: 'success', message: ALERT_SAVED_MESSAGE });
    } catch (e) {
      const msg = e instanceof Error && e.message === 'alert_limit' ? ALERT_LIMIT_MESSAGE : ALERT_ERROR_MESSAGE;
      setAlertBanner({ tone: 'danger', message: msg });
    } finally {
      setAlertBusy(false);
    }
  };
  const statsMap = current?.stats;
  // Each tutor's locality match is computed once here and handed to its card,
  // so the memoized cards keep their props across unrelated re-renders.
  const sorted = useMemo(() => {
    if (!tutors) return null;
    const rows = tutors.map((tutor) => ({
      id: tutor.id,
      price_ils: tutor.price_ils,
      tutor,
      match: studentLocality ? localityMatch(tutor, studentLocality, byId) : null,
    }));
    const distanceKm = studentLocality
      ? ({ match }: (typeof rows)[number]) => (!match || match.kind === 'online' ? null : match.km)
      : undefined;
    return sortTutors(rows, sort, statsMap ?? new Map(), new Date(), distanceKm);
  }, [tutors, sort, statsMap, studentLocality, byId]);

  const activeChips: { key: string; label: string; clear: () => void }[] = [];
  if (query.domain) {
    activeChips.push({ key: 'domain', label: DOMAINS[query.domain], clear: () => set('domain', undefined) });
  }
  if (selectedModes(query.mode)) {
    activeChips.push({
      key: 'mode',
      label: teachingModesSummary(query.mode, query.domain),
      clear: () => set('mode', undefined),
    });
  }
  if (query.week) {
    activeChips.push({ key: 'week', label: WEEK_LABEL, clear: () => set('week', undefined) });
  }
  if (query.locality !== undefined) {
    activeChips.push({
      key: 'locality',
      label: bidiPlaceName(studentLocality?.name_he ?? 'היישוב שלי'),
      clear: clearLocality,
    });
  }
  if (query.day) {
    activeChips.push({ key: 'day', label: dayLabel(query.day, today), clear: () => set('day', undefined) });
  }
  for (const s of query.subjects ?? []) {
    activeChips.push({ key: `subject-${s}`, label: s, clear: () => toggle('subjects', s) });
  }
  for (const l of query.levels ?? []) {
    activeChips.push({ key: `level-${l}`, label: l, clear: () => toggle('levels', l) });
  }
  for (const token of query.units ?? []) {
    const label = bagrutUnitFilterChipLabel(token);
    if (label) activeChips.push({ key: `unit-${token}`, label, clear: () => toggleUnit(token) });
  }
  if (query.gender) {
    activeChips.push({ key: 'gender', label: `מגדר: ${GENDER_LABELS[query.gender]}`, clear: () => set('gender', undefined) });
  }
  if (query.maxPrice !== undefined) {
    activeChips.push({ key: 'price', label: priceLabel(query.maxPrice), clear: () => set('maxPrice', undefined) });
  }
  const activeCount = activeChips.length;

  // Hero collapse: scroll-linked, on the UI thread. React state only flips
  // once, when the compact bar's filter button becomes tappable.
  const { top } = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const scrollY = useSharedValue(0);
  const [collapsed, setCollapsed] = useState(false);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  useAnimatedReaction(
    () => scrollY.value > COLLAPSE_DISTANCE * 0.75,
    (now, before) => {
      if (now !== before) scheduleOnRN(setCollapsed, now);
    },
  );
  const stageStyle = useAnimatedStyle(() => {
    const y = scrollY.value;
    if (reduce) return { transform: [{ translateY: 0 }, { scale: 1 }] };
    // Moves at half speed while scrolling; stretches on pull-down overscroll.
    return {
      transform: [{ translateY: y > 0 ? y * PARALLAX : y / 2 }, { scale: y < 0 ? 1 - y / HERO_HEIGHT : 1 }],
    };
  });
  const pillStyle = useAnimatedStyle(() => {
    const y = Math.max(scrollY.value, 0);
    return {
      opacity: interpolate(y, [COLLAPSE_DISTANCE * 0.3, COLLAPSE_DISTANCE], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: reduce ? 0 : y * PARALLAX * 0.3 }],
    };
  });
  // The join pill is only for the expanded header: it fades out before the compact buttons fade in.
  const joinStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, COLLAPSE_DISTANCE * 0.4], [1, 0], Extrapolation.CLAMP),
  }));
  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [COLLAPSE_DISTANCE * 0.55, COLLAPSE_DISTANCE], [0, 1], Extrapolation.CLAMP),
  }));

  // Latch the one-shot notice, then drop ?deleted=1 from the URL so a refresh or
  // back navigation does not show it again. The ref survives StrictMode re-runs.
  const [showDeletedBanner, setShowDeletedBanner] = useState(false);
  const deletedSeen = useRef(false);
  useEffect(() => {
    if (deleted !== '1' || deletedSeen.current) return;
    deletedSeen.current = true;
    setShowDeletedBanner(true);
    router.setParams({ deleted: undefined });
  }, [deleted]);

  return (
    <View
      style={styles.screen}
      onTouchStart={(e) => {
        // Native uses RefreshControl. A sheet drag must not reload the list behind it.
        if (Platform.OS !== 'web' || sheetOpen || sortOpen || scrollY.value > 1) {
          pullStart.current = null;
          return;
        }
        pullStart.current = touchListY(e.nativeEvent.touches);
      }}
      onTouchEnd={(e) => {
        const start = pullStart.current;
        pullStart.current = null;
        const end = touchListY(e.nativeEvent.changedTouches);
        if (start == null || end == null || sheetOpen || sortOpen) return;
        if (pullRefreshesSearch(scrollY.value <= 1, end - start)) refresh();
      }}>
      <PageTitle />
      {showDeletedBanner ? (
        // The header bar is absolutely positioned, so clear it (plus the safe area).
        <AutoHideNotice
          onHide={() => setShowDeletedBanner(false)}
          style={[styles.deletedBanner, { paddingTop: top + BAR_HEIGHT + space.sm }]}>
          <Banner tone="success" message="החשבון נמחק. תודה שהשתמשת ב־Comen" />
        </AutoHideNotice>
      ) : null}
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        refreshControl={
          Platform.OS === 'web' ? undefined : (
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />
          )
        }
        style={Platform.OS === 'web' ? (webScrollHide as object) : undefined}>
        <View testID="home-hero" style={[styles.hero, { minHeight: HERO_HEIGHT + top }]}>
          <Animated.View style={[styles.stage, stageStyle]} />
          <View style={[styles.heroInner, { paddingTop: top + BAR_HEIGHT + HERO_PAD }]}>
            <Animated.View
              style={[styles.pillRow, pillStyle]}
              pointerEvents={collapsed ? 'none' : 'auto'}
              {...hiddenFromAT(collapsed)}>
              <SummaryPill
                query={query}
                place={studentLocality?.name_he ?? null}
                today={today}
                count={activeCount}
                onPress={openSheet}
                hidden={collapsed}
              />
              <SortButton onPress={openSort} hidden={collapsed} />
            </Animated.View>
          </View>
        </View>

        <View testID="home-sheet" style={styles.body}>
          <AmbientBackground />
          <View style={styles.column}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipScroll}
              contentContainerStyle={styles.chipRow}
              directionalLockEnabled>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={activeChips.length > 0 ? `סינון, ${activeChips.length} פעילים` : 'סינון'}
                onPress={openSheet}
                hitSlop={slop(6)}
                style={styles.clearAll}>
                <Text style={styles.sortChip}>
                  סינון{activeCount > 0 ? ` (${activeCount})` : ''}
                </Text>
                <TouchSlop v={6} />
              </Pressable>
              {activeChips.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={clearEverything}
                  hitSlop={slop(6)}
                  style={styles.clearAll}>
                  <Text style={styles.clearAllLabel}>ניקוי הכול</Text>
                  <TouchSlop v={6} />
                </Pressable>
              ) : null}
              {activeChips.map((a) => (
                <AppliedChip key={a.key} label={a.label} onRemove={a.clear} />
              ))}
            </ScrollView>
            {storableAlert || alertBanner ? (
              <View style={styles.alertArea}>
                {storableAlert ? (
                  <View style={styles.alertCard}>
                    <View style={styles.alertIcon}>
                      <Icon name="notifications-outline" size={20} color={colors.primary} />
                    </View>
                    <Text style={styles.alertText}>{alertCopy}</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`התראה על ${terms.pros} חדשים`}
                      onPress={saveAlert}
                      disabled={alertBusy}
                      hitSlop={slop(6)}
                      style={({ pressed }) => [
                        styles.alertButton,
                        pressed && styles.alertButtonPressed,
                        alertBusy && styles.alertButtonBusy,
                      ]}>
                      <Text style={styles.alertButtonLabel}>{alertBusy ? 'שומרים…' : 'יצירת התראה'}</Text>
                      <TouchSlop v={6} />
                    </Pressable>
                  </View>
                ) : null}
                {alertBanner ? (
                  alertBanner.tone === 'success' ? (
                    <AutoHideNotice noticeKey={alertBanner.message} onHide={() => setAlertBanner(null)}>
                      <Banner tone={alertBanner.tone} message={alertBanner.message} />
                    </AutoHideNotice>
                  ) : (
                    <Banner tone={alertBanner.tone} message={alertBanner.message} />
                  )
                ) : null}
              </View>
            ) : null}
            <View style={styles.results}>
              {error ? <ErrorState message={error} onRetry={retry} /> : null}
              {!tutors && !error ? (
                <BusyRegion label="טוענים בעלי מקצוע">
                  <View style={{ gap: space.md }}>
                    {Array.from({ length: SKELETON_CARDS }, (_, i) => (
                      <TutorCardSkeleton key={i} />
                    ))}
                  </View>
                </BusyRegion>
              ) : null}
              {tutors?.length === 0 && query.locality !== undefined ? (
                <EmptyState
                  title={
                    studentLocality
                      ? `לא נמצאו ${terms.pros} שמגיעים ל${bidiPlaceName(studentLocality.name_he)} או עובדים אונליין.`
                      : `לא נמצאו ${terms.pros} ביישוב שלך.`
                  }
                  hint={
                    activeCount > 0
                      ? 'אפשר לחפש בכל הארץ, או להרחיב את הסינון.'
                      : 'אפשר לנקות את היישוב ולחפש בכל הארץ.'
                  }
                  action={{ title: 'ניקוי היישוב', onPress: clearLocality }}
                />
              ) : null}
              {tutors?.length === 0 && query.locality === undefined ? (
                <EmptyState
                  title={`לא נמצאו ${terms.pros} מתאימים.`}
                  hint={activeCount > 0 ? 'אפשר להרחיב את הסינון ולנסות שוב.' : undefined}
                  action={activeCount > 0 ? { title: 'ניקוי הסינון', onPress: clearAll } : undefined}
                />
              ) : null}
              {shownCount ? (
                <View style={styles.resultsMeta}>
                  <AnimatedCount count={shownCount.count} text={shownCount.text} style={ui.muted} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`מיון: ${SORT_LABELS[sort]}`}
                    onPress={openSort}
                    hitSlop={slop(14)}>
                    <Text style={styles.sortChip}>מיון: {SORT_LABELS[sort]}</Text>
                    <TouchSlop v={14} />
                  </Pressable>
                </View>
              ) : null}
              {sorted?.map(({ tutor, match }, i) => (
                <TutorCard
                  key={tutor.id}
                  tutor={tutor}
                  index={i}
                  match={match}
                  preferredSubjects={query.subjects}
                />
              ))}
            </View>
          </View>
        </View>
      </Animated.ScrollView>

      <View style={[styles.bar, { paddingTop: top, height: top + BAR_HEIGHT }]}>
        <Animated.View style={[StyleSheet.absoluteFill, barStyle]} pointerEvents="none">
          <Glass tone="deep" style={StyleSheet.absoluteFill} />
        </Animated.View>
        <View style={styles.barRow}>
          <View style={styles.brand}>
            <Image
              source={logo}
              style={styles.logo}
              accessibilityIgnoresInvertColors
              aria-hidden
              accessible={false}
              importantForAccessibility="no"
            />
            <Text style={styles.wordmark}>COMEN</Text>
          </View>
          <View style={styles.barActions}>
            <Animated.View
              style={[styles.barCompact, barStyle]}
              pointerEvents={collapsed ? 'auto' : 'none'}
              {...hiddenFromAT(!collapsed)}>
              {/* RTL row: the first child sits on the right, so the search button leads. */}
              <SearchButton count={activeCount} onPress={openSheet} hidden={!collapsed} />
              <SortButton onPress={openSort} onBrand hidden={!collapsed} />
            </Animated.View>
            {role === 'tutor' ? null : (
              <Animated.View
                style={[styles.joinSlot, joinStyle]}
                pointerEvents={collapsed ? 'none' : 'auto'}
                {...hiddenFromAT(collapsed)}>
                <PressableScale
                  accessibilityRole="link"
                  accessibilityLabel="הצטרפות כבעל מקצוע"
                  onPress={() => router.push('/become-pro')}
                  hitSlop={slop(6)}
                  style={styles.joinPill}>
                  <Text style={styles.joinPillText} numberOfLines={1}>
                    בעלי מקצוע?
                  </Text>
                  <TouchSlop v={6} />
                </PressableScale>
              </Animated.View>
            )}
          </View>
        </View>
      </View>

      <SortSheet
        open={sortOpen}
        onClose={() => setSortOpen(false)}
        value={sort}
        onChange={setSort}
        localitySelected={query.locality !== undefined}
      />
      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        query={query}
        onChange={setQuery}
        today={today}
        count={tutors?.length ?? null}
        failed={!!error}
        locality={studentLocality}
        onPickLocality={pickLocality}
        onClearLocality={clearLocality}
        onClearAll={clearEverything}
        onSaveAlert={() => {
          setSheetOpen(false);
          void saveAlert();
        }}
        alertBusy={alertBusy}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  deletedBanner: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
  },
  hero: { overflow: 'hidden', backgroundColor: colors.brandDeep },
  stage: { ...StyleSheet.absoluteFill, backgroundColor: colors.brandDeep, backgroundImage: heroGradient },
  heroInner: {
    paddingHorizontal: space.lg,
    paddingBottom: HERO_BELOW_PILL,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  joinPill: {
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.onBrandFill,
    borderWidth: 1,
    borderColor: colors.onBrandBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  joinPillText: { ...type.label, fontSize: 13, lineHeight: 18, color: colors.onPrimary },
  pill: {
    flex: 1,
    minHeight: 60,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    boxShadow: shadow.lifted,
    overflow: 'visible',
    position: 'relative',
  },
  pillText: { flex: 1, alignItems: 'flex-start' },
  pillWhat: { ...type.label, fontWeight: fonts.bold, color: colors.text, alignSelf: 'stretch' },
  pillRest: { ...type.caption, fontSize: 13, color: colors.muted, alignSelf: 'stretch' },
  round: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  roundOnPill: { width: 60, height: 60, backgroundColor: colors.background, boxShadow: shadow.lifted },
  roundOnBrand: {
    width: 44,
    height: 44,
    backgroundColor: colors.onBrandFill,
    borderWidth: 1,
    borderColor: colors.onBrandBorder,
  },
  sortGlyph: { alignItems: 'center', justifyContent: 'center' },
  sortChevUp: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderBottomWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  sortChevGap: { height: 3 },
  sortChevDown: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  count: {
    position: 'absolute',
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Hero pill: outer top shoulder at the lens end; `end` places it on the magnifier side on web RTL.
  countOnPill: { top: -6, end: 6 },
  countOnBrand: { top: -4, end: -4, borderColor: colors.brandMid },
  countText: { ...type.caption, fontSize: 11, lineHeight: 14, fontWeight: fonts.bold, color: colors.onPrimary },
  body: {
    marginTop: -radius.xl,
    paddingTop: space.md,
    paddingBottom: space.xxl,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.background,
  },
  column: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: space.md },
  // The padding (cancelled by the margin) keeps the chips' grown touch area inside the scroller.
  alertArea: { paddingHorizontal: space.lg, gap: space.sm },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm + 2,
    paddingStart: space.md,
    paddingEnd: space.sm + 2,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  alertIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertText: { ...type.small, flex: 1, color: colors.text },
  alertButton: {
    minHeight: 44,
    paddingHorizontal: space.md + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertButtonPressed: { backgroundColor: colors.primaryHover },
  alertButtonBusy: { opacity: 0.6 },
  alertButtonLabel: { ...type.caption, fontSize: 13, lineHeight: 18, fontWeight: fonts.bold, color: colors.onPrimary },
  chipScroll: { marginVertical: -6 },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: 6,
  },
  applied: {
    minHeight: 44,
    paddingStart: space.md,
    paddingEnd: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 6,
  },
  appliedPressed: { opacity: 0.7 },
  appliedLabel: { ...type.caption, fontSize: 13, lineHeight: 18, fontWeight: fonts.medium, color: colors.primary },
  appliedX: { ...type.caption, fontSize: 10, lineHeight: 14, color: colors.primary },
  clearAll: { minHeight: 32, justifyContent: 'center', paddingHorizontal: space.xs },
  clearAllLabel: {
    ...type.caption,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: fonts.medium,
    color: colors.muted,
    textDecorationLine: 'underline',
  },
  results: { paddingHorizontal: space.lg, gap: space.md },
  resultsMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  sortChip: { ...type.caption, fontSize: 13, fontWeight: fonts.medium, color: colors.primary },
  barCompact: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bar: { position: 'absolute', top: 0, left: 0, right: 0 },
  barRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  logo: { width: 30, height: 30 },
  wordmark: { ...type.heading, fontFamily: 'Rowdies', fontWeight: '400', fontSize: 22, lineHeight: 28, color: colors.onPrimary },
  barActions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // Overlays the compact buttons on the left edge, so the faded pill takes no layout width.
  joinSlot: { position: 'absolute', end: 0, top: 0, bottom: 0, justifyContent: 'center' },
});
