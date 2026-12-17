import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { colors, fonts, radius, shadow, space, type } from './theme';

type Variant = 'primary' | 'secondary' | 'destructive' | 'ghost' | 'whatsapp';

type Props = {
  title: string;
  // Spoken instead of the title when the title alone is ambiguous.
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  busy?: boolean;
  // Stretch to the width of the container.
  block?: boolean;
  // Share a row equally with sibling buttons.
  grow?: boolean;
  // Optional icon beside the label.
  icon?: IconName;
};

// Label (and spinner) colour per variant. `secondary` is the light-purple action.
const LABEL: Record<Variant, string> = {
  primary: colors.onPrimary,
  secondary: colors.primary,
  destructive: colors.danger,
  ghost: colors.primary,
  whatsapp: colors.onPrimary,
};

// The only filled / outlined action-button chrome. Links that cannot be a
// Pressable (an external anchor) reuse these; screens do not restyle a copy.
export const buttonStyles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: space.xl - 4,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  block: { alignSelf: 'stretch' },
  grow: { flex: 1, minWidth: 0 },
  primary: { backgroundColor: colors.primary, boxShadow: shadow.raised },
  secondary: { backgroundColor: colors.primaryTint },
  // Outlined, for a destructive action next to calmer ones.
  destructive: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.danger },
  ghost: { backgroundColor: 'transparent', paddingHorizontal: space.md },
  whatsapp: { backgroundColor: colors.whatsappDeep },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  disabled: { opacity: 0.45 },
  label: { ...type.body, fontWeight: fonts.bold, textAlign: 'center' },
});

export function Button({ title, accessibilityLabel, onPress, variant = 'primary', disabled, busy, block, grow, icon }: Props) {
  const inactive = disabled || busy;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!inactive, busy: !!busy }}
      onPress={onPress}
      disabled={inactive}
      style={[buttonStyles.base, buttonStyles[variant], block && buttonStyles.block, grow && buttonStyles.grow, disabled && buttonStyles.disabled]}>
      {busy ? (
        <ActivityIndicator color={LABEL[variant]} />
      ) : (
        <View style={buttonStyles.content}>
          {icon ? <Icon name={icon} size={20} color={LABEL[variant]} /> : null}
          <Text style={[buttonStyles.label, { color: LABEL[variant] }]}>{title}</Text>
        </View>
      )}
    </PressableScale>
  );
}
