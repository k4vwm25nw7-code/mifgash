import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { sendCode, verifyCode } from '@/lib/otp';

import { Button } from './Button';
import { Field } from './Field';
import { Section } from './Section';
import { ui } from './theme';

const RESEND_SECONDS = 60;

// Email then 6-digit code; on /login and the profile tab.
export function LoginForm() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function send(to: string) {
    setError(null);
    setBusy(true);
    try {
      await sendCode('email', to);
      setSentTo(to);
      setCode('');
      setWait(RESEND_SECONDS);
    } catch {
      setError('לא הצלחנו לשלוח את הקוד. נסו שוב בעוד דקה.');
    } finally {
      setBusy(false);
    }
  }

  async function submitEmail() {
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError('יש להזין כתובת מייל תקינה');
      return;
    }
    await send(value);
  }

  async function submitCode() {
    if (!sentTo) return;
    if (!/^\d{6}$/.test(code)) {
      setError('יש להזין את 6 הספרות מהמייל');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await verifyCode('email', sentTo, code);
    } catch {
      setError('הקוד שגוי או שפג תוקפו. אפשר לבקש קוד חדש.');
    } finally {
      setBusy(false);
    }
  }

  return sentTo ? (
    <Section title="הקוד מהמייל" hint={`שלחנו קוד בן 6 ספרות אל ${sentTo}.`}>
      <Field
        label="קוד"
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        placeholder="123456"
        error={error ?? undefined}
        style={styles.ltr}
      />
      <Button title="התחברות" onPress={submitCode} busy={busy} block />
      <Button
        title={wait > 0 ? `שליחה חוזרת בעוד ${wait} שניות` : 'שליחת קוד חדש'}
        variant="secondary"
        onPress={() => send(sentTo)}
        disabled={wait > 0 || busy}
        block
      />
      <Button
        title="שינוי מייל"
        variant="secondary"
        onPress={() => {
          setSentTo(null);
          setError(null);
        }}
        block
      />
      <Text style={ui.muted}>אפשר גם ללחוץ על הקישור שבמייל.</Text>
    </Section>
  ) : (
    <Section title="המייל שלך" hint="נשלח אליך קוד התחברות במייל. אין צורך בסיסמה.">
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
      <Button title="שליחת קוד התחברות" onPress={submitEmail} busy={busy} block />
    </Section>
  );
}

const styles = StyleSheet.create({
  ltr: { textAlign: 'left' },
});