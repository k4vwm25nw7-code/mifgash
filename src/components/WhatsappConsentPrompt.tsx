import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { answerWhatsappPrompt, getWhatsappConsent, subscribeWhatsappConsent } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { shouldOfferWhatsappPrompt } from '@/lib/authFlow';

import { Button } from './Button';
import { Section } from './Section';
import { colors, space, type as textType } from './theme';

// Shown once after sign-in, until the person approves WhatsApp notices or skips.
// Default stays off. A failed load hides the prompt; the profile toggle remains.
export function WhatsappConsentPrompt() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [offer, setOffer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const pull = () => {
      getWhatsappConsent(userId).then(
        (row) => {
          if (active) setOffer(shouldOfferWhatsappPrompt(row.optedIn, row.promptedAt));
        },
        () => {
          if (active) setOffer(false);
        },
      );
    };
    pull();
    const unsubscribe = subscribeWhatsappConsent(pull);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  if (!userId || !offer) return null;

  async function answer(optedIn: boolean) {
    setBusy(true);
    setError(null);
    try {
      await answerWhatsappPrompt(optedIn);
      setOffer(false);
    } catch {
      setError('לא ניתן לשמור את הבחירה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="עדכונים בווטסאפ" hint="אפשר לקבל עדכונים על מפגשים בווטסאפ למספר המאומת. בלי אישור העדכונים נשארים באפליקציה.">
      <View style={styles.row}>
        <Button title="אישור עדכונים" onPress={() => void answer(true)} busy={busy} />
        <Button title="לא עכשיו" variant="secondary" onPress={() => void answer(false)} disabled={busy} />
      </View>
      {error ? (
        <Text role="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  error: { ...textType.small, color: colors.danger },
});
