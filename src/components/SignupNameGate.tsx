import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { renameStudent, setMyName } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { accountNameError, isPlaceholderName } from '@/lib/domain';
import { useFamily } from '@/lib/family';
import { clearSignupName, signupNameArmed, subscribeSignupName } from '@/lib/signupName';

import { Button } from './Button';
import { Field } from './Field';
import { ScreenShell } from './ScreenShell';
import { Section } from './Section';
import { ErrorState, LoadingState } from './States';
import { colors } from './theme';

// Unknown until the effect reads storage, so the first paint matches the static HTML.
export function useSignupNameHold(userId: string | null): boolean | null {
  const [hold, setHold] = useState<boolean | null>(null);
  useEffect(() => {
    if (!userId) return;
    const sync = () => setHold(signupNameArmed(userId));
    const unsubscribe = subscribeSignupName(sync);
    sync();
    return unsubscribe;
  }, [userId]);
  return userId ? hold : false;
}

// After a new phone sign-up, a name is required before the rest of the app.
export function SignupNameGate() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const hold = useSignupNameHold(userId);
  const family = useFamily();
  const profile = family.family?.profiles[0] ?? null;
  const named = !!profile && !isPlaceholderName(profile.name);

  useEffect(() => {
    if (hold && named) clearSignupName();
  }, [hold, named]);

  if (hold !== true || !userId || named) return null;

  return (
    <View style={styles.cover}>
      {family.loading || hold === true && !family.family && !family.failed ? (
        <ScreenShell title="איך קוראים לך?" subtitle="השם נדרש לפני שממשיכים" back={null}>
          <LoadingState label="טוענים את החשבון" />
        </ScreenShell>
      ) : family.failed || !profile ? (
        <ScreenShell title="איך קוראים לך?" subtitle="השם נדרש לפני שממשיכים" back={null}>
          <ErrorState message="לא הצלחנו לטעון את החשבון" onRetry={() => void family.refresh()} />
        </ScreenShell>
      ) : (
        <NameForm
          userId={userId}
          profileId={profile.id}
          onSaved={async () => {
            await family.refresh();
            clearSignupName();
          }}
        />
      )}
    </View>
  );
}

function NameForm({
  userId,
  profileId,
  onSaved,
}: {
  userId: string;
  profileId: string;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const invalid = accountNameError(name);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const trimmed = name.trim();
      await renameStudent(profileId, trimmed);
      await setMyName(userId, trimmed);
      await onSaved();
    } catch {
      setError('השמירה נכשלה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScreenShell title="איך קוראים לך?" subtitle="השם נדרש לפני שממשיכים" back={null}>
      <Section hint="כך יופיע השם בשיעורים ובפנייה לבעל המקצוע.">
        <Field label="שם" value={name} onChangeText={setName} maxLength={60} error={error ?? undefined} />
        <Button title="המשך" onPress={() => void save()} busy={busy} block />
      </Section>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, zIndex: 30, backgroundColor: colors.background },
});
