import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { isEmail, isSixDigitCode, otpErrorMessage, RESEND_SECONDS } from '@/lib/authFlow';
import { formatIsraeliPhone, normalizeIsraeliPhone } from '@/lib/domain';
import { applySignupWhatsappChoice, sendCode, verifyCode, type Channel } from '@/lib/otp';
import { whatsappAuthEnabled } from '@/lib/whatsappAuth';

import { Button } from './Button';
import { CodeStep, useCountdown } from './CodeStep';
import { Field } from './Field';
import { Section } from './Section';
import { colors, radius, space, ui } from './theme';

// Email or (when flagged) SMS to a phone, then a 6-digit code; on /login and the profile tab.
export function LoginForm() {
  const waAuth = whatsappAuthEnabled();
  const [channel, setChannel] = useState<Channel>(waAuth ? 'phone' : 'email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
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
      await applySignupWhatsappChoice(whatsappOptIn);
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
        <WhatsappOptInCheck value={whatsappOptIn} onChange={setWhatsappOptIn} />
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
      <Section title="כניסה עם מספר טלפון" hint="נשלח קוד התחברות ב-SMS לנייד שלך. אין צורך בסיסמה.">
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
        <WhatsappOptInCheck value={whatsappOptIn} onChange={setWhatsappOptIn} />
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
      <WhatsappOptInCheck value={whatsappOptIn} onChange={setWhatsappOptIn} />
      <Button title="שליחת קוד התחברות" onPress={() => void submitEmail()} busy={busy} block />
      {waAuth ? <Button title="כניסה עם מספר טלפון" variant="ghost" onPress={() => switchTo('phone')} block /> : null}
    </Section>
  );
}

function WhatsappOptInCheck({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: value }}
        aria-checked={value}
        onPress={() => onChange(!value)}
        style={styles.checkRow}>
        <View style={[styles.checkBox, value && styles.checkBoxOn]}>
          {value ? <Text style={styles.checkMark}>✓</Text> : null}
        </View>
        <Text style={ui.text}>קבלת עדכונים בווטסאפ</Text>
      </Pressable>
      <Text style={ui.muted}>{WHATSAPP_OPT_IN_HINT}</Text>
    </View>
  );
}

const WHATSAPP_OPT_IN_HINT =
  'אפשר לשנות בכל עת בפרופיל. בלי מספר מאומת, אחרי כיבוי, או כשההודעה לא נמסרה, העדכונים נשלחים במייל.';

const styles = StyleSheet.create({
  ltr: { textAlign: 'left' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  checkBoxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkMark: { color: colors.onPrimary, fontSize: 14, lineHeight: 18 },
});
