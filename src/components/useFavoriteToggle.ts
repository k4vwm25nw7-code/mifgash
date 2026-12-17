import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useFavorites } from '@/lib/favoritesContext';
import { rememberPendingFavorite } from '@/lib/pendingFavorite';

import { crossfade, quick } from './motion';
import { haptic } from './PressableScale';

const ERROR_MS = 2800;

// Shared press/toggle state for FavoriteButton and TutorFavoriteButton.
export function useFavoriteToggle(tutorId: string) {
  const { canFavorite, isFavorite, toggle, ready, idsLoadFailed, reload, signedIn } = useFavorites();
  const saved = isFavorite(tutorId);
  const [error, setError] = useState(false);
  const reduce = useReducedMotion();
  const progress = useSharedValue(saved ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(saved ? 1 : 0, reduce ? crossfade : quick);
  }, [saved, reduce, progress]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(false), ERROR_MS);
    return () => clearTimeout(timer);
  }, [error]);

  const filledStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: reduce ? 1 : 0.75 + 0.25 * progress.value }],
  }));
  const outlineStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));

  const visible = canFavorite(tutorId);
  const busy = signedIn && !ready && !idsLoadFailed;

  async function onPress() {
    if (!signedIn) {
      rememberPendingFavorite(tutorId);
      router.push({ pathname: '/login', params: { next: `/tutor?id=${tutorId}` } });
      return;
    }
    if (idsLoadFailed) {
      haptic();
      await reload();
      return;
    }
    if (busy) return;
    haptic();
    setError(false);
    if (!(await toggle(tutorId))) setError(true);
  }

  return {
    visible,
    saved,
    busy,
    error,
    onPress,
    filledStyle,
    outlineStyle,
  };
}