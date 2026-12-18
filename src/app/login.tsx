import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { LegalLinks } from '@/components/LegalPage';
import { LoginForm } from '@/components/LoginForm';
import { ScreenShell } from '@/components/ScreenShell';
import { Banner } from '@/components/Section';
import { FindProButton } from '@/components/FindProButton';
import { EmptyState, LoadingState } from '@/components/States';
import { useSignupNameHold } from '@/components/SignupNameGate';
import { useAuth } from '@/lib/auth';
import { accountLabel } from '@/lib/domain';
import { internalPath } from '@/lib/nav';
import { useMagicLinkCallback } from '@/lib/useMagicLinkCallback';

function loginSubtitle(): string {
  return 'קוד ב-SMS, בלי סיסמה';
}

// The magic link's landing page (`emailRedirectTo`); the form also lives in the profile tab.
export default function Login() {
  const { session, loading } = useAuth();
  const { next } = useLocalSearchParams<{ next?: string | string[] }>();
  const callbackError = useMagicLinkCallback();
  const subtitle = loginSubtitle();

  const target = internalPath(next);
  const nameHold = useSignupNameHold(session?.user.id ?? null);
  // null: storage not read yet. true: the name gate is still in front.
  const redirecting = !!session && !!target && nameHold !== true;
  useEffect(() => {
    if (session && target && nameHold === false) router.replace(target);
  }, [session, target, nameHold]);

  if (loading || redirecting) {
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
          action={<FindProButton />}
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