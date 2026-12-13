import * as Linking from 'expo-linking';
import { type ExternalPathString, Link } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatIsraeliPhone, whatsappLink, type TutorContact } from '@/lib/domain';

import { Icon } from './Icon';
import { colors, fonts, radius, space, type, ui } from './theme';

function WhatsAppButton({ href, onOpen }: { href: string; onOpen: () => void }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const highlighted = hovered || pressed;
  const content = (
    <View style={styles.waRow} {...(Platform.OS === 'web' ? ({ dir: 'rtl' } as const) : {})}>
      <Icon name="logo-whatsapp" size={22} color={colors.whatsappOn} />
      <Text style={styles.waLabel}>שלחו הודעה בוואטסאפ</Text>
    </View>
  );
  if (Platform.OS === 'web') {
    return (
      <Link
        href={href as ExternalPathString}
        target="_blank"
        rel="noopener noreferrer"
        accessibilityRole="link"
        {...({ dir: 'rtl' } as const)}
        style={[styles.actionButton, styles.waButton, styles.waButtonWeb, highlighted && styles.waButtonActive]}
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
      onPress={onOpen}
      style={({ pressed }) => [styles.actionButton, styles.waButton, pressed && styles.waButtonActive]}>
      {content}
    </Pressable>
  );
}

// The tutor's public contact details; only the ones given, nothing when none.
// Real links, so the browser offers call/mail/open-in-new-tab and long-press.
export function ContactBlock({ contact }: { contact: TutorContact }) {
  const { phone, email, whatsapp } = contact;
  if (!phone && !email && !whatsapp) return null;
  const waHref = whatsapp ? whatsappLink(whatsapp) : '';
  return (
    <View style={styles.block}>
      <Text style={ui.muted}>יצירת קשר</Text>
      {phone ? (
        <Link href={`tel:${phone}`} style={ui.link}>
          {/* An LTR isolate keeps the dash-separated number in order inside RTL text. */}
          {`טלפון: ⁦${formatIsraeliPhone(phone)}⁩`}
        </Link>
      ) : null}
      {email ? (
        <Link href={`mailto:${email}`} style={ui.link}>
          {`מייל: ⁦${email}⁩`}
        </Link>
      ) : null}
      {whatsapp ? (
        <WhatsAppButton href={waHref} onOpen={() => void Linking.openURL(waHref).catch(() => undefined)} />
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
  waButton: { backgroundColor: colors.whatsapp },
  waButtonActive: { backgroundColor: colors.whatsappHover },
  waButtonWeb: { width: '100%' },
  waRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    width: '100%',
  },
  waLabel: { ...type.body, fontWeight: fonts.bold, color: colors.whatsappOn },
});
