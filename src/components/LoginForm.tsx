import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { formatIsraeliPhone, normalizeIsraeliPhone } from '@/lib/domain';
import { sendCode, verifyCode, type Channel } from '@/lib/otp';
import { whatsappAuthEnabled } from '@/lib/whatsappAuth';

import { Button } from './Button';
import { Field } from './Field';
import { Section } from './Section';
import { ui } from './theme';

const RESEND_SECONDS = 60;

// Email or (when flagged) phone then 6-digit code; on /login and the profile tab.
export function LoginForm() {
  const waAuth = whatsappAuthEnabled();
  const [channel, setChannel] = useState<Channel>(waAuth ? 'phone' : 'email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sentChannel, setSentChannel] = useState<Channel | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function send(active: Channel, to: string) {
    setError(null);
    setBusy(true);
    try {
      await sendCode(active, to);
      setSentTo(to);
      setSentChannel(active);
      setCode('');
      setWait(RESEND_SECONDS);
    } catch {
      setError(
        active === 'phone'
          ? 'לא הצלחנו לשלוח את הקוד. נסו שוב בעוד דקה.'
          : 'לא הצלחנו לשלוח את הקוד. נסו שוב בעוד דקה.',
      );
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
    await send('email', value);
  }

  async function submitPhone() {
    const normalized = normalizeIsraeliPhone(phone.trim());
    if ('error' in normalized) {
      setError(normalized.error);
      return;
    }
    await send('phone', normalized.phone);
  }

  async function submitCode() {
    if (!sentTo || !sentChannel) return;
    const codeHint = sentChannel === 'phone' ? 'מוואטסאפ' : 'מהמייל';
    if (!/^\d{6}$/.test(code)) {
      setError(`יש להזין את 6 הספרות ${codeHint}`);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await verifyCode(sentChannel, sentTo, code);
    } catch {
      setError('הקוד שגוי או שפג תוקפו. אפשר לבקש קוד חדש.');
    } finally {
      setBusy(false);
    }
  }

  function resetSent() {
    setSentTo(null);
    setSentChannel(null);
    setError(null);
    setCode('');
  }

  if (sentTo && sentChannel) {
    const phoneHint =
      sentChannel === 'phone' ? `שלחנו קוד בן 6 ספרות לוואטסאפ של ${formatIsraeliPhone(sentTo)}.` : null;
    const emailHint = sentChannel === 'email' ? `שלחנו קוד בן 6 ספרות אל ${sentTo}.` : null;
    return (
      <Section
        title={sentChannel === 'phone' ? 'הקוד מוואטסאפ' : 'הקוד מהמייל'}
        hint={phoneHint ?? emailHint ?? undefined}>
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
          onPress={() => void send(sentChannel, sentTo)}
          disabled={wait > 0 || busy}
          block
        />
        <Button
          title={sentChannel === 'phone' ? 'שינוי מספר' : 'שינוי מייל'}
          variant="secondary"
          onPress={resetSent}
          block
        />
        {sentChannel === 'email' ? <Text style={ui.muted}>אפשר גם ללחוץ על הקישור שבמייל.</Text> : null}
      </Section>
    );
  }

  if (waAuth && channel === 'phone') {
    return (
      <Section title="מספר הנייד שלך" hint="נשלח אליך קוד התחברות בוואטסאפ. אין צורך בסיסמה.">
        <Field
          label="נייד"
          value={phone}
          onChangeText={setPhone}
          inputMode="tel"
          keyboardType="phone-pad"
          autoComplete="tel"
          placeholder="050-1234567"
          error={error ?? undefined}
          style={styles.ltr}
        />
        <Button title="שליחת קוד התחברות" onPress={() => void submitPhone()} busy={busy} block />
        <Button
          title="לקבל קוד במייל"
          variant="ghost"
          onPress={() => {
            setChannel('email');
            setError(null);
          }}
          block
        />
      </Section>
    );
  }

  return (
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
      <Button title="שליחת קוד התחברות" onPress={() => void submitEmail()} busy={busy} block />
      {waAuth ? (
        <Button
          title="חזרה לקוד בוואטסאפ"
          variant="ghost"
          onPress={() => {
            setChannel('phone');
            setError(null);
          }}
          block
        />
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  ltr: { textAlign: 'left' },
});