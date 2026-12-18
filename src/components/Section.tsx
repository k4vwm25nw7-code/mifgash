import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Icon } from './Icon';
import { quick } from './motion';
import { PressableScale } from './PressableScale';
import { colors, fonts, radius, shadow, space, type, ui } from './theme';
import { useEnter } from './useEnter';

type Props = { title?: string; hint?: string; children: ReactNode; embedded?: boolean; action?: ReactNode };

// The one section heading: bold, text colour, heading level 2. List titles
// outside a card use this too, so a section name is not a second size.
export function SectionHeader({ children }: { children: string }) {
  return (
    <Text role="heading" aria-level={2} style={ui.heading}>
      {children}
    </Text>
  );
}

// A group of related fields or facts: a white card with a heading and an
// optional one-line explanation.
export function Section({ title, hint, children, embedded, action }: Props) {
  return (
    <View style={embedded ? styles.embedded : styles.card}>
      {title || hint || action ? (
        <View style={styles.head}>
          {title || action ? (
            <View style={styles.titleRow}>
              {title ? <SectionHeader>{title}</SectionHeader> : null}
              {action}
            </View>
          ) : null}
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

type CollapsibleProps = {
  title: string;
  // One line on the current state, shown open or closed.
  summary: string;
  hint?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
};

// A Section that shows only its title, a summary and a chevron until the
// header is tapped. The body unmounts when closed, so state that must survive
// a collapse lives in the caller.
export function CollapsibleSection({ title, summary, hint, open, onToggle, children }: CollapsibleProps) {
  const turn = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    turn.value = withTiming(open ? 1 : 0, quick);
  }, [open, turn]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  return (
    <View style={styles.card}>
      <View role="heading" aria-level={2}>
        <PressableScale
          accessibilityRole="button"
          aria-expanded={open}
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${title}, ${summary}`}
          onPress={onToggle}
          style={styles.toggle}>
          <View style={styles.toggleText}>
            <Text style={ui.heading}>{title}</Text>
            <Text style={styles.summary} numberOfLines={2}>
              {summary}
            </Text>
          </View>
          <Animated.View style={chevron}>
            <Icon name="chevron-down" size={20} color={colors.muted} />
          </Animated.View>
        </PressableScale>
      </View>
      {open ? (
        <CollapsibleBody>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
          {children}
        </CollapsibleBody>
      ) : null}
    </View>
  );
}

// The opened body fades and rises in.
function CollapsibleBody({ children }: { children: ReactNode }) {
  const entering = useEnter();
  return <Animated.View style={[styles.body, entering]}>{children}</Animated.View>;
}

// A small caption above a group of chips inside a Section.
export function GroupLabel({ children }: { children: string }) {
  return <Text style={styles.label}>{children}</Text>;
}

type Tone = 'success' | 'warning' | 'danger' | 'info';

const TONE: Record<Tone, { fill: string; text: string }> = {
  success: { fill: colors.successTint, text: colors.success },
  warning: { fill: colors.warningTint, text: colors.warning },
  danger: { fill: colors.dangerTint, text: colors.danger },
  info: { fill: colors.infoTint, text: colors.info },
};

// A one-line status or outcome: profile status, "נשמר.", a failed action.
export function Banner({ tone, message }: { tone: Tone; message: string }) {
  const { fill, text } = TONE[tone];
  return (
    <View role={tone === 'danger' ? 'alert' : 'status'} style={[styles.banner, { backgroundColor: fill }]}>
      <View style={[styles.dot, { backgroundColor: text }]} />
      <Text style={[styles.bannerText, { color: text }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    boxShadow: shadow.lifted,
  },
  embedded: { gap: space.md },
  head: { gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  hint: { ...type.small, color: colors.muted },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  toggleText: { flex: 1, gap: 2, alignItems: 'flex-start' },
  summary: { ...type.small, color: colors.muted },
  body: { gap: space.md },
  label: { ...type.label, color: colors.text },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  bannerText: { ...type.small, fontWeight: fonts.medium, flex: 1 },
});
