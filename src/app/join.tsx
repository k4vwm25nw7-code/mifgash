import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Text } from 'react-native';

import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { ScreenShell } from '@/components/ScreenShell';
import { Banner, Section } from '@/components/Section';
import { SignInPrompt } from '@/components/SignInPrompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { ui } from '@/components/theme';
import { acceptInvite, peekInvite, type InvitePreview } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useFamily } from '@/lib/family';
import { ANONYMOUS_STUDENT_LABEL, studentDisplayName } from '@/lib/domain';
import { inviteTitle } from '@/lib/familyLabels';

const browseAction = { title: 'מציאת בעל מקצוע', onPress: () => router.push('/') };

// Server error text -> Hebrew.
function joinError(message: string): string {
  if (/invite not found/.test(message)) return 'ההזמנה לא נמצאה. בקשו קישור חדש.';
  if (/invite expired/.test(message)) return 'פג תוקף ההזמנה. בקשו קישור חדש.';
  if (/already used/.test(message)) return 'כבר השתמשו בהזמנה הזו. בקשו קישור חדש.';
  if (/already a member/.test(message)) return 'כבר נמצאים במשפחה הזו.';
  if (/other members/.test(message)) return 'אי אפשר להצטרף: למשפחה הנוכחית שלך יש עוד בני משפחה.';
  if (/cannot join as a child/.test(message)) return 'אי אפשר להצטרף בהזמנה הזו: בחשבון שלך יש שיעורים של כמה תלמידים.';
  return 'ההצטרפות נכשלה. נסו שוב.';
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <ScreenShell title="הצטרפות למשפחה" subtitle="הזמנה מהמשפחה">
      {children}
    </ScreenShell>
  );
}

export default function JoinScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <Screen>
        <LoadingState label="טוענים את ההזמנה" sections={1} />
      </Screen>
    );
  }
  if (!token) {
    return (
      <Screen>
        <EmptyState title="הקישור לא תקין." action={browseAction} />
      </Screen>
    );
  }
  if (!session) {
    return (
      <Screen>
        <SignInPrompt
          message="כדי להצטרף למשפחה יש להתחבר."
          next={`/join?token=${encodeURIComponent(token)}`}
        />
      </Screen>
    );
  }
  // Keyed by user and token so a preview never carries over.
  return <Join key={`${session.user.id}:${token}`} token={token} />;
}

function Join({ token }: { token: string }) {
  const family = useFamily();
  const [preview, setPreview] = useState<InvitePreview | null | undefined>(undefined);
  const [peekError, setPeekError] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    peekInvite(token).then(
      (p) => {
        if (!active) return;
        if (p === null) {
          setPreview(null);
          setPeekError('ההזמנה לא נמצאה. בקשו קישור חדש.');
          return;
        }
        setPreview(p);
      },
      (e: unknown) => {
        if (!active) return;
        setPreview(null);
        setPeekError(joinError(e instanceof Error ? e.message : ''));
      },
    );
    return () => {
      active = false;
    };
  }, [token]);

  if (preview === undefined) {
    return (
      <Screen>
        <LoadingState label="טוענים את ההזמנה" sections={1} />
      </Screen>
    );
  }
  if (preview === null) {
    return (
      <Screen>
        <ErrorState message={peekError ?? 'ההזמנה לא נמצאה.'} />
      </Screen>
    );
  }
  if (preview.status !== 'open') {
    return (
      <Screen>
        <EmptyState
          title={preview.status === 'expired' ? 'פג תוקף ההזמנה.' : 'כבר השתמשו בהזמנה הזו.'}
          hint="בקשו מהמשפחה קישור חדש."
          action={browseAction}
        />
      </Screen>
    );
  }

  const myName = name ?? family.family?.me?.name ?? '';
  const studentName = preview.student_name ? studentDisplayName(preview.student_name).trim() : '';
  const as =
    preview.kind === 'parent'
      ? 'כהורה'
      : studentName && studentName !== ANONYMOUS_STUDENT_LABEL
        ? `עם הפרופיל של ${studentName}`
        : 'עם פרופיל תלמיד';

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await acceptInvite(token, myName);
      await family.refresh();
      router.replace('/family');
    } catch (e) {
      setError(joinError(e instanceof Error ? e.message : ''));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Section title={inviteTitle(preview.inviter_name)}>
        <Text style={ui.text}>{`ההצטרפות היא ${as}.`}</Text>
        {preview.kind === 'parent' ? (
          <Text style={ui.muted}>הורה רואה ומנהל את השיעורים של כל התלמידים במשפחה.</Text>
        ) : (
          <Text style={ui.muted}>בחשבון הזה יופיעו רק השיעורים של הפרופיל המקושר.</Text>
        )}
        <Field label="השם שלך" value={myName} onChangeText={setName} maxLength={60} />
        <Button title="הצטרפות למשפחה" onPress={accept} busy={busy} block />
      </Section>
      {error ? <Banner tone="danger" message={error} /> : null}
    </Screen>
  );
}
