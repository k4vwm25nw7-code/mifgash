import { useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { ACTION } from '@/lib/copy';
import { whatsappShareLink } from '@/lib/domain';
import { copyText, shareLink, type ShareResult } from '@/lib/share';

import { Button } from './Button';
import { QrCode } from './QrCode';
import { Section } from './Section';
import { colors, space, type, ui } from './theme';

// The pro's public link: copy, share, WhatsApp and a printable QR code. The
// join wizard shows the QR right away; the dashboard keeps it behind a button.
export function ShareProfileCard({
  title,
  hint,
  url,
  message,
  qrOpen = false,
}: {
  title: string;
  hint?: string;
  url: string;
  // The WhatsApp text, with the link in it.
  message: string;
  qrOpen?: boolean;
}) {
  const [result, setResult] = useState<ShareResult>(null);
  const [showQr, setShowQr] = useState(qrOpen);
  const canShare = Platform.OS !== 'web' || typeof navigator.share === 'function';

  async function copy() {
    setResult(null);
    setResult((await copyText(url)) ? 'copied' : 'failed');
  }
  async function share() {
    setResult(null);
    setResult(await shareLink('הדף שלי ב־Comen', url));
  }

  return (
    <Section title={title} hint={hint}>
      <Text selectable style={[styles.url, styles.urlBreak]}>
        {url}
      </Text>
      <View style={styles.stack}>
        <Button
          block
          variant="whatsapp"
          icon="logo-whatsapp"
          title="שליחה בוואטסאפ"
          onPress={() => void Linking.openURL(whatsappShareLink(message))}
        />
        <Button
          block
          title={ACTION.copyLink}
          accessibilityLabel={`${ACTION.copyLink} ${url}`}
          variant="secondary"
          onPress={() => void copy()}
        />
        {canShare ? (
          <Button
            block
            title="שיתוף"
            accessibilityLabel={`שיתוף ${url}`}
            variant="secondary"
            onPress={() => void share()}
          />
        ) : null}
      </View>
      {result === 'copied' ? (
        <Text role="status" accessibilityLiveRegion="polite" style={styles.ok}>
          הקישור הועתק
        </Text>
      ) : null}
      {result === 'shared' ? (
        <Text role="status" accessibilityLiveRegion="polite" style={styles.ok}>
          הקישור שותף
        </Text>
      ) : null}
      {result === 'failed' ? (
        <Text role="alert" accessibilityLiveRegion="polite" style={ui.error}>
          ההעתקה נכשלה. נסו שוב.
        </Text>
      ) : null}
      {showQr ? (
        <QrCode value={url} fileName="mifgash-qr.svg" />
      ) : (
        <Button title="קוד QR להדפסה" variant="ghost" onPress={() => setShowQr(true)} />
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  url: { ...type.small, color: colors.text, textAlign: 'left', writingDirection: 'ltr' },
  // Web: a long link wraps inside the card instead of overflowing it.
  urlBreak: (Platform.OS === 'web' ? { wordBreak: 'break-all' } : {}) as TextStyle,
  stack: { gap: space.sm, width: '100%' },
  ok: { ...type.small, color: colors.success },
});
