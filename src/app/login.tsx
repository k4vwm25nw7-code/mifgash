import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { LegalLinks } from '@/components/LegalPage';
import { ScreenShell } from '@/components/ScreenShell';
import { Banner, Section } from '@/components/Section';
import { EmptyState, LoadingState } from '@/components/States';
import { ui } from '@/components/theme';
import { useAuth } from '@/lib/auth';
import { sendCode, verifyCode } from '@/lib/otp';
import { useMagicLinkCallback } from '@/lib/useMagicLinkCallback';

const RESEND_SECONDS = 60;

// Only paths inside the app, never another origin.
function internalPath(next: string | undefined): Href | null {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? (next as Href) : null;
}

export default function Login() {
  const { session, loading } = useAuth();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const callbackError = useMagicLinkCallback();

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const target = internalPath(next);
  useEffect(() => {
    if (session && target) router.replace(target);
  }, [session, target]);

  if (loading) {
    return (
      <ScreenShell title="התחברות" subtitle="קוד למייל, בלי סיסמה">
        <LoadingState label="טוענים" sections={1} />
      </ScreenShell>
    );
  }

  if (session) {
    return (
      <ScreenShell title="התחברות" subtitle="כבר התחברת">
        <EmptyState
          title={`מחובר/ת כ-${session.user.email}`}
          action={{ title: 'מציאת מורה', onPress: () => router.push('/') }}
        />
      </ScreenShell>
    );
  }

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

  return (
    <ScreenShell title="התחברות" subtitle="קוד למייל, בלי סיסמה">
      {callbackError ? <Banner tone="danger" message={callbackError} /> : null}
      {sentTo ? (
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
      )}
      <LegalLinks />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  ltr: { textAlign: 'left' },
});
