import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ListItem } from '@/components/ListItem';
import { ScreenShell } from '@/components/ScreenShell';
import { SignInPrompt } from '@/components/SignInPrompt';
import { FindProButton } from '@/components/FindProButton';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { TutorCard, TutorCardSkeleton } from '@/components/TutorCard';
import { space } from '@/components/theme';
import { listBlockedIds, listFavoriteTutors } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Tutor } from '@/lib/domain';
import { excludeBlocked } from '@/lib/moderation';
import { useAccount } from '@/lib/account';
import { useFavorites } from '@/lib/favoritesContext';

function Screen({ children }: { children?: ReactNode }) {
  return (
    <ScreenShell title="מועדפים" back={null}>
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
  const account = useAccount();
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
        <SignInPrompt message="כדי לראות את המועדפים שלך יש להתחבר." next="/favorites" />
      </Screen>
    );
  }
  if (role === 'tutor') {
    return (
      <Screen>
        <EmptyState title="שמירת בעלי מקצוע זמינה לחשבונות תלמיד בלבד." />
      </Screen>
    );
  }
  // Keyed by user and profile so an account switch drops the previous list.
  return <SavedTutors key={`${session.user.id}:${account.profileId ?? ''}`} />;
}

function SavedTutors() {
  const account = useAccount();
  const profileId = account.profileId;
  const accountReady = !account.loading && !account.failed;
  const { ids, ready, idsLoadFailed, reload } = useFavorites();
  const [tutors, setTutors] = useState<Tutor[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  // Only the newest fetch may update the list or the error.
  const latest = useRef(0);

  const load = useCallback(() => {
    if (!accountReady || !profileId) return () => undefined;
    const request = ++latest.current;
    setLoadError(false);
    Promise.all([listFavoriteTutors(profileId), reload(), listBlockedIds()]).then(
      ([list, , blocked]) => {
        if (request !== latest.current) return;
        setTutors(excludeBlocked(list, new Set(blocked)));
      },
      () => request === latest.current && setLoadError(true),
    );
    return () => {
      latest.current++;
    };
  }, [accountReady, profileId, reload]);

  // Refetch on every focus: tutors saved on other screens (or devices) since.
  useFocusEffect(load);

  const loadErrorState = account.failed ? (
    <ErrorState message="לא הצלחנו לטעון את פרטי החשבון" onRetry={() => void account.refresh()} />
  ) : loadError || idsLoadFailed ? (
    <ErrorState message="לא הצלחנו לטעון את המועדפים" onRetry={load} />
  ) : null;

  if (loadErrorState) {
    return (
      <Screen>
        {loadErrorState}
      </Screen>
    );
  }
  // Without a student profile nothing is loaded and nothing can be saved.
  // Unsaving here removes the card at once; a failed unsave brings it back.
  const saved =
    accountReady && !profileId ? [] : tutors && ready && accountReady ? tutors.filter((t) => ids.has(t.id)) : null;
  if (!saved) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }
  return (
    <Screen>
      {saved.length === 0 ? (
        <EmptyState
          title="עוד לא שמרת בעלי מקצוע."
          hint="לוחצים על הלב בכרטיס של בעל מקצוע, והוא יחכה לך כאן."
          action={<FindProButton />}
        />
      ) : null}
      {/* Stays mounted when the last card leaves, so that card can fade out. */}
      <View style={styles.list}>
        {saved.map((t, i) => (
          <ListItem key={t.id}>
            <TutorCard tutor={t} index={i} />
          </ListItem>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
});