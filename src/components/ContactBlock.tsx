import * as Linking from 'expo-linking';
import { type ExternalPathString, Link } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { formatIsraeliPhone, whatsappLink, type TutorContact } from '@/lib/domain';

import { colors, fonts, radius, space, type, ui } from './theme';

// The tutor's public contact details; only the ones given, nothing when none.
// Real links, so the browser offers call/mail/open-in-new-tab and long-press.
export function ContactBlock({ contact }: { contact: TutorContact }) {
  const { phone, email, whatsapp } = contact;
  if (!phone && !email && !whatsapp) return null;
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
        Platform.OS === 'web' ? (
          <Link href={whatsappLink(whatsapp) as ExternalPathString} target="_blank" rel="noopener noreferrer" style={styles.button}>
            שלחו הודעה בוואטסאפ
          </Link>
        ) : (
          <Text accessibilityRole="link" onPress={() => void Linking.openURL(whatsappLink(whatsapp)).catch(() => undefined)} style={styles.button}>
            שלחו הודעה בוואטסאפ
          </Text>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.xs, alignItems: 'flex-start' },
  // Same look as a secondary Button.
  button: {
    ...type.body,
    fontWeight: fonts.bold,
    color: colors.primary,
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    paddingHorizontal: space.xl - 4,
    paddingVertical: 12,
    marginTop: space.xs,
    overflow: 'hidden',
  },
});
