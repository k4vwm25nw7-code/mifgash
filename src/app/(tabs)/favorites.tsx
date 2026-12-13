import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import { SignInPrompt } from '@/components/SignInPrompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { TutorCard, TutorCardSkeleton } from '@/components/TutorCard';
import { space } from '@/components/theme';
import { listFavoriteTutors } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Tutor } from '@/lib/domain';
import { useFavorites } from '@/lib/favoritesContext';

function Screen({ children }: { children?: ReactNode }) {
  return (
    <ScreenShell title="מועדפים" subtitle="המורים ששמרת, במקום אחד." back={null}>
      {children}
    </ScreenShell>
  );
}

function Loading() {
  return (
    <LoadingState label="טוענים את המועדפים">
      {[0, 1, 2].map((i) => (
        <TutorCardSkeleton key={i} />
      ))}
    </LoadingState>
  );
}

export default function Favorites() {
  const { session, loading, role, roleLoading } = useAuth();
  if (loading || roleLoading) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }
  if (!session) {
    return (
      <Screen>
        <SignInPrompt message="כדי לראות את המועדפים שלך יש להתחבר." />
      </Screen>
    );
  }
  if (role === 'tutor') {
    return (
      <Screen>
        <EmptyState title="שמירת מורים זמינה לחשבונות תלמיד בלבד." />
      </Screen>
    );
  }
  // Keyed by user so switching accounts drops the previous user's list.
  return <SavedTutors key={session.user.id} />;
}

const browseAction = { title: 'חיפוש מורים', onPress: () => router.push('/'), primary: true };

function SavedTutors() {
  const { ids, ready, idsLoadFailed, reload } = useFavorites();
  const [tutors, setTutors] = useState<Tutor[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  // Only the newest fetch may update the list or the error.
  const latest = useRef(0);

  const load = useCallback(() => {
    const request = ++latest.current;
    setLoadError(false);
    Promise.all([listFavoriteTutors(), reload()]).then(
      ([list]) => {
        if (request !== latest.current) return;
        setTutors(list);
      },
      () => request === latest.current && setLoadError(true),
    );
    return () => {
      latest.current++;
    };
  }, [reload]);

  // Refetch on every focus: tutors saved on other screens (or devices) since.
  useFocusEffect(load);

  if (loadError || idsLoadFailed) {
    return (
      <Screen>
        <ErrorState
          message="לא הצלחנו לטעון את המועדפים"
          onRetry={load}
        />
      </Screen>
    );
  }
  if (!tutors || !ready) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  // Unsaving here removes the card at once; a failed unsave brings it back.
  const saved = tutors.filter((t) => ids.has(t.id));
  return (
    <Screen>
      {saved.length === 0 ? (
        <EmptyState
          title="עוד לא שמרת מורים."
          hint="לוחצים על הלב בכרטיס של מורה, והוא יחכה לך כאן."
          action={browseAction}
        />
      ) : (
        <View style={styles.list}>
          {saved.map((t, i) => (
            <TutorCard key={t.id} tutor={t} index={i} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
});
