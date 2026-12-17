import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { isSixDigitCode, otpErrorMessage, RESEND_SECONDS } from '@/lib/authFlow';
import { formatIsraeliPhone, isFreshSignup, normalizeIsraeliPhone } from '@/lib/domain';
import { sendCode, verifyCode } from '@/lib/otp';
import { armSignupName } from '@/lib/signupName';

import { Button } from './Button';
import { CodeStep, useCountdown } from './CodeStep';
import { Field } from './Field';
import { Section } from './Section';

// Phone is the only sign-in. Email is an optional contact added from the profile.
export function LoginForm() {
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
      await sendCode(to);
      setSentTo(to);
      setCode('');
      startWait(RESEND_SECONDS);
    } catch (e) {
      setError(otpErrorMessage(e, 'send'));
    } finally {
      setBusy(false);
    }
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
      setError('יש להזין את 6 הספרות מה-SMS');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const user = await verifyCode(sentTo, code);
      if (user && isFreshSignup(user.created_at, Date.now())) armSignupName(user.id);
    } catch (e) {
      setError(otpErrorMessage(e, 'verify'));
    } finally {
      setBusy(false);
    }
  }

  function changeNumber() {
    setSentTo(null);
    setError(null);
    setCode('');
  }

  if (sentTo) {
    return (
      <CodeStep
        title="קוד ב-SMS"
        hint={`שלחנו קוד בן 6 ספרות ב-SMS אל ⁦${formatIsraeliPhone(sentTo)}⁩.`}
        code={code}
        onChangeCode={setCode}
        error={error}
        busy={busy}
        submitTitle="התחברות"
        onSubmit={() => void submitCode()}
        wait={wait}
        onResend={() => void send(sentTo)}
        changeTitle="שינוי מספר"
        onChange={changeNumber}
      />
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
    </Section>
  );
}

const styles = StyleSheet.create({
  ltr: { textAlign: 'left' },
});
