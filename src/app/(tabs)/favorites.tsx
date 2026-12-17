import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import { SignInPrompt } from '@/components/SignInPrompt';
import { StudentSwitcher } from '@/components/StudentSwitcher';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { TutorCard, TutorCardSkeleton } from '@/components/TutorCard';
import { space } from '@/components/theme';
import { listBlockedIds, listFavoriteTutors, listTutorStats } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Tutor, TutorStats } from '@/lib/domain';
import { excludeBlocked } from '@/lib/moderation';
import { useFamily } from '@/lib/family';
import { useFavorites } from '@/lib/favoritesContext';

function Screen({ children }: { children?: ReactNode }) {
  return (
    <ScreenShell title="מועדפים" subtitle="בעלי המקצוע ששמרת, במקום אחד." back={null}>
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
  const family = useFamily();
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
        <EmptyState title="שמירת בעלי מקצוע זמינה לחשבונות תלמיד בלבד." />
      </Screen>
    );
  }
  // Keyed by user and profile so account or student switch drops the previous list.
  return <SavedTutors key={`${session.user.id}:${family.selectedId ?? ''}`} />;
}

const browseAction = { title: 'חיפוש בעלי מקצוע', onPress: () => router.push('/'), primary: true };

function SavedTutors() {
  const family = useFamily();
  const profileId = family.selectedId;
  const familyReady = !family.loading && !family.failed;
  const { ids, ready, idsLoadFailed, reload } = useFavorites();
  const [tutors, setTutors] = useState<Tutor[] | null>(null);
  const [stats, setStats] = useState<Map<string, TutorStats>>(new Map());
  const [loadError, setLoadError] = useState(false);
  // Only the newest fetch may update the list or the error.
  const latest = useRef(0);

  const load = useCallback(() => {
    if (!familyReady || !profileId) return () => undefined;
    const request = ++latest.current;
    setLoadError(false);
    // A missing rating list still shows the saved tutors; the card stays blank where there is no rating.
    Promise.all([listFavoriteTutors(profileId), reload(), listBlockedIds(), listTutorStats().catch(() => [] as TutorStats[])]).then(
      ([list, , blocked, statRows]) => {
        if (request !== latest.current) return;
        setTutors(excludeBlocked(list, new Set(blocked)));
        setStats(new Map(statRows.map((s) => [s.tutor_id, s])));
      },
      () => request === latest.current && setLoadError(true),
    );
    return () => {
      latest.current++;
    };
  }, [familyReady, profileId, reload]);

  // Refetch on every focus: tutors saved on other screens (or devices) since.
  useFocusEffect(load);

  const switcher = (
    <StudentSwitcher
      label="מועדפים של"
      profiles={family.profiles}
      selectedId={profileId}
      onSelect={(id) => family.select(id)}
    />
  );

  const loadErrorState = family.failed ? (
    <ErrorState message="לא הצלחנו לטעון את פרטי המשפחה" onRetry={() => void family.refresh()} />
  ) : loadError || idsLoadFailed ? (
    <ErrorState message="לא הצלחנו לטעון את המועדפים" onRetry={load} />
  ) : null;

  if (loadErrorState) {
    return (
      <Screen>
        {familyReady ? switcher : null}
        {loadErrorState}
      </Screen>
    );
  }
  // Without a student profile nothing is loaded and nothing can be saved.
  // Unsaving here removes the card at once; a failed unsave brings it back.
  const saved =
    familyReady && !profileId ? [] : tutors && ready && familyReady ? tutors.filter((t) => ids.has(t.id)) : null;
  if (!saved) {
    return (
      <Screen>
        {familyReady ? switcher : null}
        <Loading />
      </Screen>
    );
  }
  return (
    <Screen>
      {switcher}
      {saved.length === 0 ? (
        <EmptyState
          title="עוד לא שמרת בעלי מקצוע."
          hint="לוחצים על הלב בכרטיס של בעל מקצוע, והוא יחכה לך כאן."
          action={browseAction}
        />
      ) : (
        <View style={styles.list}>
          {saved.map((t, i) => (
            <TutorCard key={t.id} tutor={t} index={i} stats={stats.get(t.id)} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
});