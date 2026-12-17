import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/Button';
import { ScreenShell } from '@/components/ScreenShell';
import { Banner, Section } from '@/components/Section';
import { EmptyState, ErrorState } from '@/components/States';
import { unsubscribeTutorAlert } from '@/lib/api';
import { ACTION } from '@/lib/copy';

const homeAction = { title: ACTION.backHome, onPress: () => router.push('/') };

const INTRO =
  'קיבלתם מייל על פרופיל בעל מקצוע חדש שמתאים להתראה ששמרתם. אם לא רוצים עוד מיילים כאלה, אפשר לבטל את ההתראה כאן.';

const SUCCESS = 'ההתראה בוטלה. לא יישלחו עוד מיילים עבור התראה זו.';

export default function UnsubscribeScreen() {
  const { token } = useLocalSearchParams<{ token?: string | string[] }>();
  const raw = Array.isArray(token) ? token[0] : token;
  const trimmed = raw?.trim() ?? '';

  if (!trimmed) {
    return (
      <ScreenShell title="ביטול התראה" subtitle="התראות על בעלי מקצוע חדשים">
        <EmptyState
          title="אין בקישור מזהה להתראה."
          hint="אפשר לחזור לעמוד הבית ולנהל התראות מהפרופיל אחרי התחברות."
          action={homeAction}
        />
      </ScreenShell>
    );
  }

  return <UnsubscribeConfirm token={trimmed} />;
}

function UnsubscribeConfirm({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);

  async function submit() {
    setBusy(true);
    setError(false);
    let failed: boolean;
    try {
      failed = (await unsubscribeTutorAlert(token)) !== null;
    } catch {
      failed = true;
    } finally {
      setBusy(false);
    }
    if (failed) setError(true);
    else setDone(true);
  }

  if (done) {
    return (
      <ScreenShell title="ביטול התראה" subtitle="התראות על בעלי מקצוע חדשים">
        <EmptyState title={SUCCESS} action={homeAction} />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell title="ביטול התראה" subtitle="התראות על בעלי מקצוע חדשים">
      <Section>
        <Banner tone="info" message={INTRO} />
        {error ? (
          <ErrorState message="לא הצלחנו לבטל את ההתראה. נסו שוב." retryTitle={ACTION.retry} onRetry={submit} />
        ) : (
          <Button title="ביטול ההתראה" onPress={submit} busy={busy} />
        )}
      </Section>
    </ScreenShell>
  );
}