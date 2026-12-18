import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAccount } from '@/lib/account';
import { renameStudent, setMyName } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { accountNameError, isPlaceholderName, signupNameHint } from '@/lib/domain';
import { clearSignupName } from '@/lib/signupName';

import { Button } from './Button';
import { Field } from './Field';
import { ScreenShell } from './ScreenShell';
import { Section } from './Section';
import { ErrorState, LoadingState } from './States';
import { colors } from './theme';
import { useSignupNameHold } from './useSignupNameHold';

export { useSignupNameHold };

// After a new phone sign-up, a name is required before the rest of the app.
export function SignupNameGate() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const hold = useSignupNameHold(userId);
  const account = useAccount();
  const profile = account.account?.profiles.find((p) => p.id === account.profileId) ?? null;
  const hint = signupNameHint(usePathname());
  const named = !!profile && !isPlaceholderName(profile.name);

  useEffect(() => {
    if (hold && named) clearSignupName();
  }, [hold, named]);

  if (hold !== true || !userId || named) return null;

  return (
    <View style={styles.cover}>
      {account.loading || hold === true && !account.account && !account.failed ? (
        <ScreenShell title="איך קוראים לך?" subtitle="השם נדרש לפני שממשיכים" back={null}>
          <LoadingState label="טוענים את החשבון" />
        </ScreenShell>
      ) : account.failed || !profile ? (
        <ScreenShell title="איך קוראים לך?" subtitle="השם נדרש לפני שממשיכים" back={null}>
          <ErrorState message="לא הצלחנו לטעון את החשבון" onRetry={() => void account.refresh()} />
        </ScreenShell>
      ) : (
        <NameForm
          hint={hint}
          userId={userId}
          profileId={profile.id}
          onSaved={async () => {
            await account.refresh();
            clearSignupName();
          }}
        />
      )}
    </View>
  );
}

function NameForm({
  hint,
  userId,
  profileId,
  onSaved,
}: {
  hint: string;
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
      <Section hint={hint}>
        <Field label="שם" value={name} onChangeText={setName} maxLength={60} error={error ?? undefined} />
        <Button title="המשך" onPress={() => void save()} busy={busy} block />
      </Section>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, zIndex: 30, backgroundColor: colors.background },
});
