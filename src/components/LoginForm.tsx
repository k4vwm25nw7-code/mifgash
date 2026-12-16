import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { isEmail, isSixDigitCode, otpErrorMessage, RESEND_SECONDS } from '@/lib/authFlow';
import { formatIsraeliPhone, normalizeIsraeliPhone } from '@/lib/domain';
import { sendCode, verifyCode, type Channel } from '@/lib/otp';
import { whatsappAuthEnabled } from '@/lib/whatsappAuth';

import { Button } from './Button';
import { CodeStep, useCountdown } from './CodeStep';
import { Field } from './Field';
import { Section } from './Section';
import { ui } from './theme';

// Email or (when flagged) WhatsApp phone, then a 6-digit code; on /login and the profile tab.
export function LoginForm() {
  const waAuth = whatsappAuthEnabled();
  const [channel, setChannel] = useState<Channel>(waAuth ? 'phone' : 'email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, startWait] = useCountdown();

  async function send(to: string) {
    setError(null);
    setBusy(true);
    try {
      await sendCode(channel, to);
      setSentTo(to);
      setCode('');
      startWait(RESEND_SECONDS);
    } catch (e) {
      setError(otpErrorMessage(e, 'send'));
    } finally {
      setBusy(false);
    }
  }

  async function submitEmail() {
    const value = email.trim();
    if (!isEmail(value)) {
      setError('יש להזין כתובת מייל תקינה');
      return;
    }
    await send(value);
  }

  async function submitPhone() {
    const normalized = normalizeIsraeliPhone(phone.trim());
    if ('error' in normalized) {
      setError(normalized.error);
      return;
    }
    await send(normalized.phone);
  }

  async function submitCode() {
    if (!sentTo) return;
    if (!isSixDigitCode(code)) {
      setError(`יש להזין את 6 הספרות ${channel === 'phone' ? 'מווטסאפ' : 'מהמייל'}`);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await verifyCode(channel, sentTo, code);
    } catch (e) {
      setError(otpErrorMessage(e, 'verify'));
    } finally {
      setBusy(false);
    }
  }

  function switchTo(next: Channel) {
    setChannel(next);
    setSentTo(null);
    setError(null);
    setCode('');
  }

  if (sentTo) {
    const phoneSent = channel === 'phone';
    return (
      <CodeStep
        title={phoneSent ? 'הקוד מווטסאפ' : 'הקוד מהמייל'}
        hint={
          phoneSent
            ? `שלחנו קוד בן 6 ספרות לווטסאפ של ⁦${formatIsraeliPhone(sentTo)}⁩.`
            : `שלחנו קוד בן 6 ספרות אל ${sentTo}.`
        }
        code={code}
        onChangeCode={setCode}
        error={error}
        busy={busy}
        submitTitle="התחברות"
        onSubmit={() => void submitCode()}
        wait={wait}
        onResend={() => void send(sentTo)}
        changeTitle={phoneSent ? 'שינוי מספר' : 'שינוי מייל'}
        onChange={() => switchTo(channel)}>
        {phoneSent ? (
          <Button title="לא קיבלת? כניסה במייל" variant="ghost" onPress={() => switchTo('email')} block />
        ) : (
          <Text style={ui.muted}>אפשר גם ללחוץ על הקישור שבמייל.</Text>
        )}
      </CodeStep>
    );
  }

  if (waAuth && channel === 'phone') {
    return (
      <Section title="כניסה עם ווטסאפ" hint="נשלח קוד התחברות לווטסאפ של הנייד שלך. אין צורך בסיסמה.">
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
        <Button title="כניסה במייל" variant="ghost" onPress={() => switchTo('email')} block />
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
      {waAuth ? <Button title="כניסה עם ווטסאפ" variant="ghost" onPress={() => switchTo('phone')} block /> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  ltr: { textAlign: 'left' },
});
