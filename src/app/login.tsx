import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect } from 'react';

import { LegalLinks } from '@/components/LegalPage';
import { LoginForm } from '@/components/LoginForm';
import { ScreenShell } from '@/components/ScreenShell';
import { Banner } from '@/components/Section';
import { EmptyState, LoadingState } from '@/components/States';
import { useAuth } from '@/lib/auth';
import { useMagicLinkCallback } from '@/lib/useMagicLinkCallback';

// Only paths inside the app, never another origin.
function internalPath(next: string | undefined): Href | null {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? (next as Href) : null;
}

// The magic link's landing page (`emailRedirectTo`); the form also lives in the profile tab.
export default function Login() {
  const { session, loading } = useAuth();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const callbackError = useMagicLinkCallback();

  const target = internalPath(next);
  useEffect(() => {
    if (session && target) router.replace(target);
  }, [session, target]);

  if (loading) {
    return (
      <ScreenShell title="התחברות" subtitle="קוד למייל, בלי סיסמה">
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
    <ScreenShell title="התחברות" subtitle="קוד למייל, בלי סיסמה">
      {callbackError ? <Banner tone="danger" message={callbackError} /> : null}
      <LoginForm />
      <LegalLinks />
    </ScreenShell>
  );
}