import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Button } from '@/components/Button';
import { Chip, ChoiceRow } from '@/components/Chip';
import { Field } from '@/components/Field';
import { crossfade, ENTER_RISE, sheetOpen } from '@/components/motion';
import { backToBrowse, ScreenShell } from '@/components/ScreenShell';
import { Banner, GroupLabel, Section } from '@/components/Section';
import { SuccessBurst } from '@/components/SuccessBurst';
import { space, ui } from '@/components/theme';
import { sendContactMessage } from '@/lib/api';
import { ACTION } from '@/lib/copy';
import {
  CONTACT_CATEGORIES,
  contactErrorText,
  contactSubmitNoticeText,
  MESSAGE_MAX,
  type ContactSubmitResult,
  messageLength,
  validateContact,
  type ContactCategory,
} from '@/lib/contact';

// Fades and rises in over 300 ms, ease-out with no overshoot.
function Reveal({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(1, reduce ? crossfade : sheetOpen);
  }, [reduce, progress]);
  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: reduce ? 0 : (1 - progress.value) * ENTER_RISE }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

export default function Contact() {
  const [category, setCategory] = useState<ContactCategory>(CONTACT_CATEGORIES[0]);
  const [message, setMessage] = useState('');
  const [replyEmail, setReplyEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<ContactSubmitResult | false>(false);
  // Set after mount (not during the static render).
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  async function submit() {
    const checked = validateContact({ category, message, replyEmail });
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setBusy(true);
    setError(null);
    let code: string | null;
    try {
      code = await sendContactMessage({
        ...checked.value,
        website,
        elapsedMs: Date.now() - openedAt.current,
      });
    } catch {
      code = 'network';
    } finally {
      setBusy(false);
    }
    if (code && code !== 'queued') setError(code);
    else setSentNotice(code === 'queued' ? 'queued' : 'delivered');
  }

  const messageError = error === 'message_short' || error === 'message_long' ? contactErrorText(error) : undefined;
  const emailError = error === 'email' ? contactErrorText(error) : undefined;
  const otherError = error && !messageError && !emailError ? contactErrorText(error) : null;

  return (
    <ScreenShell title="יצירת קשר" subtitle="שאלה, בעיה או רעיון? נשמח לשמוע.">
      {sentNotice ? (
        <Reveal>
          <Section>
            <SuccessBurst celebrate={false} />
            <Text role="status" style={styles.done}>
              {contactSubmitNoticeText(sentNotice)}
            </Text>
            <Button title={ACTION.backHome} variant="secondary" onPress={backToBrowse.onPress} block />
          </Section>
        </Reveal>
      ) : (
        <Section>
          <View style={styles.group}>
            <GroupLabel>נושא הפנייה</GroupLabel>
            <ChoiceRow label="נושא הפנייה">
              {CONTACT_CATEGORIES.map((c) => (
                <Chip kind="radio" key={c} label={c} selected={c === category} onPress={() => setCategory(c)} />
              ))}
            </ChoiceRow>
          </View>
          <Field
            label="ההודעה"
            multiline
            value={message}
            onChangeText={(v) => {
              setMessage(v);
              if (messageError) setError(null);
            }}
            placeholder="במה אפשר לעזור?"
            // react-native-web sets dir="auto", which lays out the empty field LTR.
            style={styles.rtl}
            hint={`${messageLength(message)}/${MESSAGE_MAX}`}
            error={messageError}
          />
          <Field
            label="מייל לתשובה (לא חובה)"
            value={replyEmail}
            onChangeText={(v) => {
              setReplyEmail(v);
              if (emailError) setError(null);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            error={emailError}
          />
          {/* Honeypot: invisible and unreachable for people, filled by bots. Labelled
            too, for audits that do not honour aria-hidden. */}
          <View
            style={styles.honeypot}
            aria-hidden
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden>
            <TextInput
              value={website}
              onChangeText={setWebsite}
              tabIndex={-1}
              autoComplete="off"
              accessibilityLabel="אתר אינטרנט"
            />
          </View>
          {otherError ? (
            <Reveal>
              <Banner tone="danger" message={otherError} />
            </Reveal>
          ) : null}
          <Button title="שליחה" onPress={submit} busy={busy} block />
        </Section>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  done: { ...ui.heading, textAlign: 'center' },
  rtl: { writingDirection: 'rtl' },
  honeypot: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden', pointerEvents: 'none' },
});
