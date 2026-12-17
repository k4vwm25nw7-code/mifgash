import * as Linking from 'expo-linking';
import { type ExternalPathString, Link } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatIsraeliPhone, whatsappLink, type TutorContact } from '@/lib/domain';

import { Icon, type IconName } from './Icon';
import { colors, fonts, radius, space, type, ui } from './theme';

function ContactButton({
  href,
  icon,
  label,
  accessibilityLabel,
  variant,
  newTab,
}: {
  href: string;
  icon: IconName;
  label: string;
  accessibilityLabel?: string;
  variant: 'whatsapp' | 'brand';
  newTab?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const highlighted = hovered || pressed;
  const wa = variant === 'whatsapp';
  const base = wa ? styles.waButton : styles.brandButton;
  const active = wa ? styles.waButtonActive : styles.brandButtonActive;
  const content = (
    <View style={styles.row} {...(Platform.OS === 'web' ? ({ dir: 'rtl' } as const) : {})}>
      <Icon name={icon} size={wa ? 22 : 20} color={wa ? colors.whatsappOn : colors.primary} />
      <Text style={wa ? styles.waLabel : styles.brandLabel}>{label}</Text>
    </View>
  );
  if (Platform.OS === 'web') {
    return (
      <Link
        href={href as ExternalPathString}
        {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        accessibilityRole="link"
        accessibilityLabel={accessibilityLabel}
        {...({ dir: 'rtl' } as const)}
        style={[styles.actionButton, base, styles.actionButtonWeb, highlighted && active]}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => {
          setHovered(false);
          setPressed(false);
        }}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}>
        {content}
      </Link>
    );
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      onPress={() => void Linking.openURL(href).catch(() => undefined)}
      style={({ pressed }) => [styles.actionButton, base, pressed && active]}>
      {content}
    </Pressable>
  );
}

// The tutor's public contact details; only the ones given, nothing when none.
// Real links, so the browser offers call/mail/open-in-new-tab and long-press.
export function ContactBlock({ contact }: { contact: TutorContact }) {
  const { phone, email, whatsapp } = contact;
  if (!phone && !email && !whatsapp) return null;
  // An LTR isolate keeps the dash-separated number in order inside RTL text.
  const phoneLabel = phone ? `⁦${formatIsraeliPhone(phone)}⁩` : '';
  return (
    <View style={styles.block}>
      <Text style={ui.muted}>יצירת קשר</Text>
      {phone ? (
        <ContactButton
          href={`tel:${phone}`}
          icon="call-outline"
          label={phoneLabel}
          accessibilityLabel={`התקשרות ${phoneLabel}`}
          variant="brand"
        />
      ) : null}
      {email ? (
        <ContactButton
          href={`mailto:${email}`}
          icon="mail-outline"
          label="שליחת מייל"
          accessibilityLabel={`שליחת מייל ל־⁦${email}⁩`}
          variant="brand"
        />
      ) : null}
      {whatsapp ? (
        <ContactButton
          href={whatsappLink(whatsapp)}
          icon="logo-whatsapp"
          label="וואטסאפ"
          accessibilityLabel="שליחת הודעה בוואטסאפ"
          variant="whatsapp"
          newTab
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.xs, alignItems: 'flex-start', width: '100%' },
  actionButton: {
    alignSelf: 'stretch',
    minHeight: 44,
    paddingHorizontal: space.xl - 4,
    paddingVertical: 12,
    borderRadius: radius.md,
    marginTop: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  actionButtonWeb: { width: '100%' },
  waButton: { backgroundColor: colors.whatsapp },
  waButtonActive: { backgroundColor: colors.whatsappHover },
  // 1px border keeps the outer size equal to the borderless WhatsApp button.
  brandButton: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 11,
    paddingHorizontal: space.xl - 5,
  },
  brandButtonActive: { backgroundColor: colors.primaryTint },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    width: '100%',
  },
  waLabel: { ...type.body, fontWeight: fonts.bold, color: colors.whatsappOn },
  brandLabel: { ...type.body, fontWeight: fonts.bold, color: colors.primary },
});
