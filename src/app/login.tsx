import { router } from 'expo-router';

import { LegalLinks } from '@/components/LegalPage';
import { LoginForm } from '@/components/LoginForm';
import { ScreenShell } from '@/components/ScreenShell';
import { Banner } from '@/components/Section';
import { EmptyState, LoadingState } from '@/components/States';
import { useAuth } from '@/lib/auth';
import { useMagicLinkCallback } from '@/lib/useMagicLinkCallback';

// The magic link's landing page (`emailRedirectTo`); the form also lives in the profile tab.
export default function Login() {
  const { session, loading } = useAuth();
  const callbackError = useMagicLinkCallback();

  if (loading) {
    return (
      <ScreenShell title="התחברות" subtitle="קישור למייל, בלי סיסמה">
        <LoadingState label="טוענים" sections={1} />
      </ScreenShell>
    );
  }

  if (session) {
    return (
      <ScreenShell title="התחברות" subtitle="כבר התחברת">
        <EmptyState
          title={`מחובר/ת כ-${session.user.email}`}
          action={{ title: 'מציאת מורה', onPress: () => router.push('/') }}
        />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell title="התחברות" subtitle="קישור למייל, בלי סיסמה">
      {callbackError ? <Banner tone="danger" message={callbackError} /> : null}
      <LoginForm />
      <LegalLinks />
    </ScreenShell>
  );
}
