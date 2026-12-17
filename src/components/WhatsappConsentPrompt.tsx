import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { answerWhatsappPrompt, getWhatsappConsent, subscribeWhatsappConsent } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { shouldOfferWhatsappPrompt } from '@/lib/authFlow';

import { Button } from './Button';
import { Section } from './Section';
import { useSignupNameHold } from './useSignupNameHold';
import { colors, space, type as textType } from './theme';

// A "לא עכשיו" in this tab stays dismissed even if the card remounts before the write returns.
const dismissedForSession = new Set<string>();

const ONBOARDING = new Set(['/become-pro', '/become-tutor', '/join']);

// Shown once after sign-in, until the person approves WhatsApp notices or skips.
// Default stays off. A failed load hides the prompt; the profile toggle remains.
// Hidden on the name gate and the join wizards, and it closes the moment "לא עכשיו" is tapped.
export function WhatsappConsentPrompt() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const pathname = usePathname();
  const hold = useSignupNameHold(userId ?? null);
  const [offer, setOffer] = useState(false);
  const [pending, setPending] = useState<'yes' | 'no' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onboarding = hold !== false || ONBOARDING.has(pathname);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const pull = () => {
      if (dismissedForSession.has(userId)) {
        if (active) setOffer(false);
        return;
      }
      getWhatsappConsent(userId).then(
        (row) => {
          if (!active || dismissedForSession.has(userId)) return;
          setOffer(shouldOfferWhatsappPrompt(row.optedIn, row.promptedAt));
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

  if (!userId || !offer || onboarding) return null;

  function answer(optedIn: boolean) {
    if (!userId || pending) return;
    // Close first. The write still has to land; a failure brings the card back.
    dismissedForSession.add(userId);
    setOffer(false);
    setError(null);
    setPending(optedIn ? 'yes' : 'no');
    void (async () => {
      try {
        await answerWhatsappPrompt(optedIn);
      } catch {
        dismissedForSession.delete(userId);
        setOffer(true);
        setError('לא ניתן לשמור את הבחירה. נסו שוב.');
      } finally {
        setPending(null);
      }
    })();
  }

  return (
    <Section title="עדכונים בווטסאפ" hint="אפשר לקבל עדכונים על מפגשים בווטסאפ למספר המאומת. בלי אישור העדכונים נשארים באפליקציה.">
      <View style={styles.row}>
        <Button title="אישור עדכונים" onPress={() => answer(true)} busy={pending === 'yes'} disabled={pending !== null} />
        <Button title="לא עכשיו" variant="secondary" onPress={() => answer(false)} busy={pending === 'no'} disabled={pending !== null} />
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
