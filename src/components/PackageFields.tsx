import { StyleSheet, Text } from 'react-native';

import { ui } from '@/components/theme';
import { digitsOnly, formatPackage, PACKAGE_PRICE_MAX, PACKAGE_SESSIONS_MAX, parsePackage } from '@/lib/domain';

import { Field } from './Field';

// Optional punch card on one service. Empty means no card. The line is display-only.
export function PackageFields({
  sessions,
  price,
  onSessions,
  onPrice,
  name,
}: {
  sessions: string;
  price: string;
  onSessions: (value: string) => void;
  onPrice: (value: string) => void;
  /** Service name, so several cards on one screen have distinct labels. */
  name?: string;
}) {
  const parsed = parsePackage(sessions, price);
  const label = parsed && !('error' in parsed) ? formatPackage(parsed.sessions, parsed.price_ils) : null;
  const sessionsLabel = name ? `מפגשים בכרטיסייה: ${name}` : 'מפגשים בכרטיסייה (לא חובה)';
  const priceLabel = name ? `מחיר כרטיסייה: ${name}` : 'מחיר כרטיסייה (₪, לא חובה)';
  return (
    <>
      <Field
        label={sessionsLabel}
        value={sessions}
        onChangeText={(value) => onSessions(digitsOnly(value).slice(0, String(PACKAGE_SESSIONS_MAX).length))}
        inputMode="numeric"
        maxLength={String(PACKAGE_SESSIONS_MAX).length}
        style={styles.ltr}
      />
      <Field
        label={priceLabel}
        value={price}
        onChangeText={(value) => onPrice(digitsOnly(value).slice(0, String(PACKAGE_PRICE_MAX).length))}
        inputMode="numeric"
        maxLength={String(PACKAGE_PRICE_MAX).length}
        style={styles.ltr}
      />
      {label ? <Text style={ui.muted}>{label}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  ltr: { textAlign: 'left' },
});
