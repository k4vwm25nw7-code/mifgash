import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { LegalLinks } from '@/components/LegalPage';
import { LoginForm } from '@/components/LoginForm';
import { ScreenShell } from '@/components/ScreenShell';
import { Banner } from '@/components/Section';
import { EmptyState, LoadingState } from '@/components/States';
import { useAuth } from '@/lib/auth';
import { accountLabel } from '@/lib/domain';
import { internalPath } from '@/lib/nav';
import { useMagicLinkCallback } from '@/lib/useMagicLinkCallback';
import { whatsappAuthEnabled } from '@/lib/whatsappAuth';

function loginSubtitle(): string {
  return whatsappAuthEnabled() ? 'קוד ב-SMS או במייל, בלי סיסמה' : 'קוד למייל, בלי סיסמה';
}

// The magic link's landing page (`emailRedirectTo`); the form also lives in the profile tab.
export default function Login() {
  const { session, loading } = useAuth();
  const { next } = useLocalSearchParams<{ next?: string | string[] }>();
  const callbackError = useMagicLinkCallback();
  const subtitle = loginSubtitle();

  const target = internalPath(next);
  useEffect(() => {
    if (session && target) router.replace(target);
  }, [session, target]);

  if (loading) {
    return (
      <ScreenShell title="התחברות" subtitle={subtitle}>
        <LoadingState label="טוענים" sections={1} />
      </ScreenShell>
    );
  }

  if (session) {
    return (
      <ScreenShell title="התחברות" subtitle="כבר התחברת">
        <EmptyState
          title={`התחברת עם ${accountLabel(session.user)}`}
          action={{ title: 'מציאת בעל מקצוע', onPress: () => router.push('/') }}
        />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell title="התחברות" subtitle={subtitle}>
      {callbackError ? <Banner tone="danger" message={callbackError} /> : null}
      <LoginForm />
      <LegalLinks />
    </ScreenShell>
  );
}