import { useState } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { Section } from '@/components/Section';
import { colors, space, type, ui } from '@/components/theme';
import { LESSON_REMINDER_ACTION, LESSON_REMINDER_OFFER } from '@/lib/pushPrompt';
import { registerForPush } from '@/lib/push';

type OfferState = 'offer' | 'on' | 'denied';

// Native only. Web has no push, so the block stays out of the layout.
export function LessonReminderOffer({ moment }: { moment: 'booking' | 'profile' }) {
  const [state, setState] = useState<OfferState>('offer');
  if (Platform.OS === 'web') return null;

  async function enable() {
    const result = await registerForPush(moment);
    setState(result === 'granted' ? 'on' : 'denied');
  }

  return (
    <Section>
      <Text style={ui.text}>{LESSON_REMINDER_OFFER}</Text>
      {state === 'on' ? <Text style={styles.ok}>התזכורות פעילות במכשיר הזה.</Text> : null}
      {state === 'denied' ? (
        <Text style={styles.denied}>אי אפשר לשלוח תזכורות בלי אישור ההתראות בהגדרות המכשיר.</Text>
      ) : null}
      {state === 'offer' ? <Button title={LESSON_REMINDER_ACTION} onPress={() => void enable()} /> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  ok: { ...type.small, color: colors.muted },
  denied: { ...type.small, color: colors.danger, marginTop: space.xs },
});
