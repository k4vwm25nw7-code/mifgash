import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { isEmail, isSixDigitCode, otpErrorMessage, RESEND_SECONDS } from '@/lib/authFlow';
import { formatIsraeliPhone, normalizeIsraeliPhone } from '@/lib/domain';
import { sendCode, verifyCode, type Channel } from '@/lib/otp';

import { Button } from './Button';
import { CodeStep, useCountdown } from './CodeStep';
import { Field } from './Field';
import { Section } from './Section';
import { colors, type as textType } from './theme';

// Phone is the only new sign-in. An existing email login uses the small link,
// then adds a phone to the same account from the profile.
export function LoginForm() {
  const [channel, setChannel] = useState<Channel>('phone');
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
      setError(`יש להזין את 6 הספרות ${channel === 'phone' ? 'מה-SMS' : 'מהמייל'}`);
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
        title={phoneSent ? 'קוד ב-SMS' : 'הקוד מהמייל'}
        hint={
          phoneSent
            ? `שלחנו קוד בן 6 ספרות ב-SMS אל ⁦${formatIsraeliPhone(sentTo)}⁩.`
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
        {phoneSent ? null : <Text style={textType.small}>אפשר גם ללחוץ על הקישור שבמייל.</Text>}
      </CodeStep>
    );
  }

  if (channel === 'email') {
    return (
      <Section title="חשבון ישן עם מייל" hint="נשלח קוד למייל. אחרי הכניסה מוסיפים מספר טלפון לאותו חשבון.">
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
        <Pressable accessibilityRole="link" onPress={() => switchTo('phone')} style={styles.legacy}>
          <Text style={styles.legacyText}>כניסה עם מספר טלפון</Text>
        </Pressable>
      </Section>
    );
  }

  return (
    <Section title="כניסה עם מספר טלפון" hint="נשלח קוד התחברות ב-SMS לנייד. אין צורך בסיסמה.">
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
      <Pressable accessibilityRole="link" onPress={() => switchTo('email')} style={styles.legacy}>
        <Text style={styles.legacyText}>יש לי חשבון ישן עם מייל</Text>
      </Pressable>
    </Section>
  );
}

const styles = StyleSheet.create({
  ltr: { textAlign: 'left' },
  legacy: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  legacyText: { ...textType.small, color: colors.primary, textDecorationLine: 'underline' },
});
