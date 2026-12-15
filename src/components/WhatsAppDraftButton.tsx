import * as Linking from 'expo-linking';
import { Link, type ExternalPathString } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import { jerusalemDay } from '@/lib/domain';
import { formatDayLabel, formatTimeRange } from '@/lib/format';
import { copyText, type ShareResult } from '@/lib/share';
import {
  whatsAppDraftLabel,
  whatsAppDraftMessage,
  whatsAppDraftUrl,
  type WhatsAppDraftInput,
} from '@/lib/whatsappDraft';

import { Button } from './Button';

type Props = {
  draft: WhatsAppDraftInput;
  // Null hides the WhatsApp control. The text can still be copied.
  phone: string | null;
};

function draftName(name: string): string {
  const trimmed = name.replace(/\s+/g, ' ').trim();
  return !trimmed || trimmed === 'תלמיד/ה' || trimmed === 'ללא שם' ? 'ללא שם' : trimmed;
}

// Name, Israel date and hours, then the button. Used where the lesson card
// is not already showing those.
export function WhatsAppDraftRow({ draft, phone }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={styles.name}>{draftName(draft.studentName)}</Text>
        <Text style={styles.when}>
          {formatDayLabel(jerusalemDay(new Date(draft.start)))} · {formatTimeRange(draft.start, draft.end)}
        </Text>
      </View>
      <WhatsAppDraftButton draft={draft} phone={phone} />
    </View>
  );
}

// Opens a prefilled chat, or copies the same text when no number is saved.
// The pro sends the message; this never delivers one.
export function WhatsAppDraftButton({ draft, phone }: Props) {
  const [result, setResult] = useState<ShareResult>(null);
  const text = whatsAppDraftMessage(draft);
  const label = whatsAppDraftLabel(draft, phone);

  if (!phone) {
    return (
      <View style={styles.wrap}>
        <Button
          title="העתקת ההודעה"
          accessibilityLabel={label}
          variant="secondary"
          onPress={() => {
            setResult(null);
            void copyText(text).then((ok) => setResult(ok ? 'copied' : 'failed'));
          }}
        />
        {result === 'copied' ? <Text style={styles.ok}>ההודעה הועתקה</Text> : null}
        {result === 'failed' ? <Text style={ui.error}>ההעתקה נכשלה. נסו שוב.</Text> : null}
      </View>
    );
  }

  const url = whatsAppDraftUrl(phone, text, Platform.OS === 'web' ? 'web' : 'native');
  if (Platform.OS === 'web') {
    return (
      <Link
        href={url as ExternalPathString}
        target="_blank"
        rel="noopener noreferrer"
        accessibilityRole="link"
        accessibilityLabel={label}
        style={styles.hit}>
        <Text style={styles.linkLabel}>וואטסאפ</Text>
      </Link>
    );
  }
  return (
    <Button
      title="וואטסאפ"
      accessibilityLabel={label}
      variant="secondary"
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  text: { gap: 2, flexGrow: 1, flexShrink: 1 },
  name: { ...type.body, fontWeight: fonts.bold, color: colors.text },
  when: { ...type.small, color: colors.muted },
  wrap: { gap: space.xs, alignItems: 'flex-start' },
  hit: {
    backgroundColor: colors.primaryTint,
    minHeight: 48,
    paddingHorizontal: space.xl - 4,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  linkLabel: { ...type.label, fontWeight: fonts.bold, color: colors.primary },
  ok: { ...type.small, color: colors.success },
});
