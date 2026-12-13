import { router } from 'expo-router';

<<<<<<< HEAD
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { LegalLinks } from '@/components/LegalPage';
=======
import { LoginForm } from '@/components/LoginForm';
>>>>>>> 48ec6a1 (Extract the sign-in form into LoginForm)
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
<<<<<<< HEAD
      {sent ? (
        <Section>
          <Banner tone="success" message="שלחנו לך קישור התחברות למייל" />
          <Text style={ui.muted}>
            {`פתחו את המייל ולחצו על הקישור כדי להתחבר. יש לפתוח את הקישור ${SAME_PLACE} שבו ביקשתם אותו.`}
          </Text>
        </Section>
      ) : (
        <Section title="המייל שלך" hint="נשלח אליך קישור התחברות במייל. אין צורך בסיסמה.">
          <Field
            label="מייל"
            value={email}
            onChangeText={setEmail}
            inputMode="email"
            autoCapitalize="none"
            autoComplete="email"
            placeholder="name@example.com"
            error={error ?? undefined}
            style={styles.ltr}
          />
          <Button title="שליחת קישור התחברות" onPress={submit} busy={busy} block />
        </Section>
      )}
      <LegalLinks />
=======
      <LoginForm />
>>>>>>> 48ec6a1 (Extract the sign-in form into LoginForm)
    </ScreenShell>
  );
}
