import { useState } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';

import { sendMagicLink } from '@/lib/api';

import { Button } from './Button';
import { Field } from './Field';
import { Banner, Section } from './Section';
import { ui } from './theme';

// The magic link works only where it was requested (PKCE).
const SAME_PLACE = Platform.OS === 'web' ? 'באותו דפדפן' : 'באותו מכשיר';

// Email field that sends a magic sign-in link; on /login and the profile tab.
export function LoginForm() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError('יש להזין כתובת מייל תקינה');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await sendMagicLink(value);
      setSent(true);
    } catch {
      setError('לא הצלחנו לשלוח את הקישור. נסו שוב בעוד דקה.');
    } finally {
      setBusy(false);
    }
  }

  return sent ? (
    <Section>
      <Banner tone="success" message="שלחנו לך קישור התחברות למייל" />
      <Text style={ui.muted}>
        {`פתחו את המייל ולחצו על הקישור כדי להתחבר. יש לפתוח את הקישור ${SAME_PLACE} שבו ביקשתם אותו.`}
      </Text>
    </Section>
  ) : (
    <Section title="המייל שלך" hint="נשלח אליך קישור התחברות במייל. אין צורך בסיסמה.">
      <Field
        label="מייל"
        value={email}
        onChangeText={setEmail}
        inputMode="email"
        autoCapitalize="none"
        autoComplete="email"
        placeholder="name@example.com"
        error={error ?? undefined}
        style={styles.ltr}
      />
      <Button title="שליחת קישור התחברות" onPress={submit} busy={busy} block />
    </Section>
  );
}

const styles = StyleSheet.create({
  ltr: { textAlign: 'left' },
});
