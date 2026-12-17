import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getBusy } from '@/lib/api';
import { addDays, busyWindow, computeSlots, firstOpenSlot, groupSlotsByPeriod, jerusalemDay, SLOT_PERIOD_LABEL, slotCovered, weekdayOf, WEEKDAYS, type SlotPeriod, type AvailabilityRule, type BusyRange, type LessonType, type TimeOff, type TimeWindow, type TutorSettings, slotCountLabel } from '@/lib/domain';
import { formatDayLabel, formatRelativeDay, formatShortDay, formatTime } from '@/lib/format';
import { useNow } from '@/lib/useNow';

import { Enter } from './Enter';
import { PressableScale } from './PressableScale';
import { slop, TouchSlop } from './TouchSlop';
import { Skeleton, useShimmer } from './Skeleton';
import { EmptyState, ErrorState, LoadingState } from './States';
import { colors, fonts, radius, shadow, space, type, ui } from './theme';

type Props = {
  tutorId: string;
  settings: TutorSettings;
  lessonType: LessonType;
  rules: AvailabilityRule[];
  timeOff: TimeOff[];
  // When rescheduling: the booking being moved does not block its own slots,
  // and its current start is not offered (moving there would change nothing).
  excludeStart?: string;
  onSelect: (startsAt: string) => void;
};

type Loaded = { busy: BusyRange[]; range: TimeWindow };

const STRIP_FADE_WIDTH = 20;

// Same footprint as the nearest-slot card, the day strip and a row of slots.
export function SlotsSkeleton() {
  const shimmer = useShimmer();
  return (
    <LoadingState label="טוענים מועדים פנויים">
      <View style={styles.wrap}>
        <Skeleton shimmer={shimmer} style={styles.skeletonNearest} />
        <View style={styles.strip}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} shimmer={shimmer} style={styles.skeletonDay} />
          ))}
        </View>
        <Skeleton shimmer={shimmer} style={styles.skeletonCaption} />
        <View style={styles.grid}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} shimmer={shimmer} style={styles.skeletonSlot} />
          ))}
        </View>
      </View>
    </LoadingState>
  );
}

// Date strip for the booking horizon plus the free slots of the chosen day.
// Busy ranges are refetched whenever the screen gains focus and whenever the
// Israel day changes (the strip then moves on by a day); slots for every day
// are computed locally with the same rules as the server (free_slots_at),
// against a clock that keeps ticking while the screen is open. Only slots
// inside the loaded window are shown.
export function SlotPicker({ tutorId, settings, lessonType, rules, timeOff, excludeStart, onSelect }: Props) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const now = useNow();
  const today = now ? jerusalemDay(now) : null;
  const { horizon_days: horizonDays, buffer_min: bufferMin } = settings;

  // Only the newest fetch may update the slots or the error.
  const latest = useRef(0);
  // "now" is only known on the client, so it is read in the effect, never during render.
  const load = useCallback(() => {
    if (!today) return;
    const request = ++latest.current;
    const range = busyWindow(new Date(), { horizon_days: horizonDays, buffer_min: bufferMin });
    getBusy(tutorId, new Date(range.from), new Date(range.to)).then(
      (busy) => {
        if (request !== latest.current) return;
        setLoaded({ busy, range });
        setFailed(false);
      },
      () => request === latest.current && setFailed(true),
    );
    return () => {
      latest.current++;
    };
  }, [tutorId, horizonDays, bufferMin, today]);
  useFocusEffect(load);

  const days = useMemo(() => {
    if (!loaded || !now) return [];
    const busy = loaded.busy.filter((b) => excludeStart === undefined || Date.parse(b.start) !== Date.parse(excludeStart));
    const today = jerusalemDay(now);
    return Array.from({ length: settings.horizon_days }, (_, i) => {
      const day = addDays(today, i);
      const slots = computeSlots({
        day,
        now,
        lessonMinutes: lessonType.minutes,
        rules,
        timeOff,
        busy,
        settings,
      }).filter(
        (slot) =>
          slotCovered(slot, lessonType.minutes, settings.buffer_min, loaded.range) &&
          (excludeStart === undefined || slot.getTime() !== Date.parse(excludeStart)),
      );
      return { day, slots };
    });
  }, [loaded, now, excludeStart, lessonType.minutes, rules, timeOff, settings]);

  const nearest = useMemo(() => firstOpenSlot(days), [days]);
  const firstOpenDay = nearest?.day ?? null;
  const day = useMemo(() => {
    if (!firstOpenDay) return null;
    return (
      days.find((d) => d.day === chosenDay && d.slots.length > 0) ?? days.find((d) => d.day === firstOpenDay) ?? null
    );
  }, [days, chosenDay, firstOpenDay]);
  const slotGroups = useMemo(() => (day ? groupSlotsByPeriod(day.slots) : []), [day]);
  const [expandedByDay, setExpandedByDay] = useState<Partial<Record<string, Set<SlotPeriod>>>>({});

  const expanded = useMemo(() => {
    if (!day) return new Set<SlotPeriod>();
    const saved = expandedByDay[day.day];
    if (saved) return saved;
    return new Set<SlotPeriod>(slotGroups.map((g) => g.period));
  }, [day, expandedByDay, slotGroups]);

  if (failed) {
    const retry = () => {
      setFailed(false);
      load();
    };
    return <ErrorState message="לא הצלחנו לטעון את המועדים הפנויים" onRetry={retry} />;
  }
  if (!loaded || !now) return <SlotsSkeleton />;
  if (!day) return <EmptyState title="אין כרגע מועדים פנויים." />;

  const togglePeriod = (period: SlotPeriod) => {
    if (!day) return;
    setExpandedByDay((prev) => {
      const current = prev[day.day] ?? expanded;
      const next = new Set<SlotPeriod>(current);
      if (next.has(period)) next.delete(period);
      else next.add(period);
      return { ...prev, [day.day]: next };
    });
  };

  return (
    <Enter>
      <View style={styles.wrap}>
        {nearest ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`המועד הפנוי הקרוב: ${formatRelativeDay(nearest.day, today)} ${formatTime(nearest.slot)}`}
            onPress={() => onSelect(nearest.slot.toISOString())}
            style={styles.nearest}>
            <Text style={styles.nearestCaption}>המועד הפנוי הקרוב</Text>
            <Text style={styles.nearestWhen}>
              {formatRelativeDay(nearest.day, today)} · {formatTime(nearest.slot)}
            </Text>
          </PressableScale>
        ) : null}
        <View style={styles.stripWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.strip, styles.stripScrollPad]}>
            {days.map((d) => {
              const open = d.slots.length > 0;
              const selected = d.day === day.day;
              return (
                <PressableScale
                  key={d.day}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: !open }}
                  accessibilityLabel={formatDayLabel(d.day)}
                  disabled={!open}
                  onPress={() => setChosenDay(d.day)}
                  style={[styles.day, selected && styles.daySelected, !open && styles.dayClosed]}>
                  <Text style={[styles.dayName, selected && styles.selectedText]}>{WEEKDAYS[weekdayOf(d.day)]}</Text>
                  <Text style={[styles.dayDate, selected && styles.selectedText]}>{formatShortDay(d.day)}</Text>
                </PressableScale>
              );
            })}
          </ScrollView>
          {Platform.OS === 'web' ? <View pointerEvents="none" style={styles.stripFade} /> : null}
        </View>
        <Text style={ui.muted}>{formatDayLabel(day.day)} · שעון ישראל</Text>
        <View style={styles.groupList}>
          {slotGroups.map(({ period, slots }) => {
            const open = expanded.has(period);
            return (
              <View key={period} style={styles.group}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={`${SLOT_PERIOD_LABEL[period]} · ${slotCountLabel(slots.length)}`}
                  onPress={() => togglePeriod(period)}
                  style={styles.groupHeader}>
                  <Text style={styles.groupTitle}>
                    {SLOT_PERIOD_LABEL[period]} · {slotCountLabel(slots.length)}
                  </Text>
                </PressableScale>
                {open ? (
                  <View style={styles.grid}>
                    {slots.map((slot) => (
                      <PressableScale
                        key={slot.toISOString()}
                        accessibilityRole="button"
                        accessibilityLabel={formatTime(slot)}
                        onPress={() => onSelect(slot.toISOString())}
                        hitSlop={slop(2)}
                        style={styles.slot}>
                        <Text style={styles.slotText}>{formatTime(slot)}</Text>
                        <TouchSlop v={2} />
                      </PressableScale>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>
    </Enter>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  nearest: {
    minHeight: 56,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primaryTint,
    justifyContent: 'center',
    gap: 2,
  },
  nearestCaption: { ...type.caption, color: colors.primary },
  nearestWhen: { ...type.body, fontWeight: fonts.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  stripWrap: { position: 'relative' },
  strip: { flexDirection: 'row', gap: space.sm },
  stripScrollPad: { paddingEnd: STRIP_FADE_WIDTH },
  stripFade: {
    position: 'absolute',
    end: 0,
    top: 0,
    bottom: 0,
    width: STRIP_FADE_WIDTH,
    // RTL: later days sit on the inline-end; fade hints overflow on that edge.
    backgroundImage: `linear-gradient(to right, ${colors.background}, transparent)`,
  },
  day: {
    width: 58,
    paddingVertical: space.sm + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  daySelected: { backgroundColor: colors.primary, borderColor: colors.primary, boxShadow: shadow.raised },
  dayClosed: { opacity: 0.35 },
  dayName: { ...type.caption, fontSize: 13, color: colors.muted },
  dayDate: { ...type.body, fontWeight: fonts.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  selectedText: { color: colors.onPrimary },
  groupList: { gap: space.sm },
  group: { gap: space.sm },
  groupHeader: {
    minHeight: 44,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  groupTitle: { ...type.label, color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  slot: {
    width: '22.5%',
    minHeight: 40,
    paddingHorizontal: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotText: { ...type.body, fontSize: 15, fontWeight: fonts.bold, color: colors.primary, fontVariant: ['tabular-nums'] },
  skeletonNearest: { height: 56, borderRadius: radius.lg },
  skeletonDay: { width: 58, height: 60, borderRadius: radius.lg },
  skeletonCaption: { width: 160, height: 12 },
  skeletonSlot: { width: 76, height: 44, borderRadius: radius.pill },
});
