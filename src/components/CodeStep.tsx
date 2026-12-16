import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { cleanCode } from '@/lib/authFlow';

import { Button } from './Button';
import { Field } from './Field';
import { Section } from './Section';

// Seconds left before a code may be sent again; `start(n)` restarts it.
export function useCountdown(): [number, (seconds: number) => void] {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, setLeft];
}

type Props = {
  title: string;
  hint: string;
  code: string;
  onChangeCode: (code: string) => void;
  error: string | null;
  busy: boolean;
  submitTitle: string;
  onSubmit: () => void;
  wait: number;
  onResend: () => void;
  changeTitle: string;
  onChange: () => void;
  children?: ReactNode;
};

// The 6-digit code entry shared by sign-in and adding a phone or email.
export function CodeStep(props: Props) {
  return (
    <Section title={props.title} hint={props.hint}>
      <Field
        label="קוד"
        value={props.code}
        onChangeText={(v) => props.onChangeCode(cleanCode(v))}
        inputMode="numeric"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        placeholder="123456"
        error={props.error ?? undefined}
        style={styles.ltr}
      />
      <Button title={props.submitTitle} onPress={props.onSubmit} busy={props.busy} block />
      <Button
        title={props.wait > 0 ? `שליחה חוזרת בעוד ${props.wait} שניות` : 'שליחת קוד חדש'}
        variant="secondary"
        onPress={props.onResend}
        disabled={props.wait > 0 || props.busy}
        block
      />
      <Button title={props.changeTitle} variant="secondary" onPress={props.onChange} block />
      {props.children}
    </Section>
  );
}

const styles = StyleSheet.create({
  ltr: { textAlign: 'left' },
});
