import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';

import { haptic, PressableScale } from './PressableScale';
import { colors, fonts, radius, shadow, space, type } from './theme';
import { RADIUS_MAX_KM, RADIUS_MIN_KM, RADIUS_STEP_KM, snapRadius } from '@/lib/domain';

const THUMB = 28;
const RANGE = RADIUS_MAX_KM - RADIUS_MIN_KM;

type Props = { value: number; onChange: (km: number) => void };

// Travel radius, 5-50 km in 5 km steps: drag the thumb, or use the -/+ buttons
// (also the keyboard and screen reader path). The track is laid out in flow
// (filled bar, thumb, empty bar), so it follows the writing direction on web
// (RTL) and native alike; the drag reads that direction from the layout.
export function RadiusSlider({ value, onChange }: Props) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [rtl, setRtl] = useState(false);
  // Read by the gesture callbacks, which are created once so a drag keeps its
  // state while the value changes underneath it.
  const [drag] = useState(() => ({ start: value, value, onChange, trackWidth: 0, rtl: false }));
  useEffect(() => {
    Object.assign(drag, { value, onChange, trackWidth, rtl });
  });

  const set = (km: number) => {
    const next = snapRadius(km);
    if (next === value) return;
    haptic();
    onChange(next);
  };

  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        drag.start = drag.value;
      },
      onPanResponderMove: (_, g) => {
        const usable = drag.trackWidth - THUMB;
        if (usable <= 0) return;
        const next = snapRadius(drag.start + (((drag.rtl ? -g.dx : g.dx) / usable) * RANGE));
        if (next === drag.value) return;
        // Updated here too so moves before the next commit compare against it.
        drag.value = next;
        haptic();
        drag.onChange(next);
      },
    }),
  );

  const fraction = (value - RADIUS_MIN_KM) / RANGE;
  const label = `טווח הגעה ${value} קילומטר`;

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.title}>טווח הגעה</Text>
        <View style={styles.valuePill}>
          <Text style={styles.valueText}>{value} ק״מ</Text>
        </View>
      </View>
      <View style={styles.row}>
        <StepButton
          icon="remove"
          label="הקטנת הטווח"
          disabled={value <= RADIUS_MIN_KM}
          onPress={() => set(value - RADIUS_STEP_KM)}
        />
        <View
          {...responder.panHandlers}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="טווח הגעה"
          accessibilityValue={{ min: RADIUS_MIN_KM, max: RADIUS_MAX_KM, now: value, text: label }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) =>
            set(value + (e.nativeEvent.actionName === 'increment' ? RADIUS_STEP_KM : -RADIUS_STEP_KM))
          }
          onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
          style={styles.track}>
          <View
            style={[styles.bar, styles.barOn, { flexGrow: fraction }]}
            // In RTL the filled bar starts at the far (right) edge.
            onLayout={(e) => setRtl(e.nativeEvent.layout.x > 0)}
          />
          <View style={styles.thumb}>
            <View style={styles.thumbDot} />
          </View>
          <View style={[styles.bar, styles.barOff, { flexGrow: 1 - fraction }]} />
        </View>
        <StepButton
          icon="add"
          label="הגדלת הטווח"
          disabled={value >= RADIUS_MAX_KM}
          onPress={() => set(value + RADIUS_STEP_KM)}
        />
      </View>
      <View style={styles.scale}>
        <Text style={styles.scaleText}>{RADIUS_MIN_KM} ק״מ</Text>
        <Text style={styles.scaleText}>{RADIUS_MAX_KM} ק״מ</Text>
      </View>
    </View>
  );
}

function StepButton({ icon, label, disabled, onPress }: {
  icon: 'add' | 'remove';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      haptics={false}
      onPress={onPress}
      style={[styles.step, disabled && styles.stepDisabled]}>
      <Ionicons name={icon} size={20} color={disabled ? colors.muted : colors.primary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...type.label, color: colors.text },
  valuePill: {
    minHeight: 28,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    justifyContent: 'center',
  },
  valueText: { ...type.label, fontWeight: fonts.bold, color: colors.primary, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  track: {
    flex: 1,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    userSelect: 'none',
  },
  bar: { height: 6, flexBasis: 0, borderRadius: radius.pill },
  barOn: { backgroundColor: colors.primary },
  barOff: { backgroundColor: colors.border },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    boxShadow: shadow.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbDot: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.primary },
  step: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: { backgroundColor: colors.surface },
  scale: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 48 },
  scaleText: { ...type.caption, color: colors.muted },
});
