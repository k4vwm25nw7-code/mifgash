import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { addFavorite, listFavoriteIds, removeFavorite } from './api';
import { useAuth } from './auth';
import { toggleFavorite } from './favorites';

type FavoritesState = {
  ids: ReadonlySet<string>;
  // The signed-in viewer's saved ids are loaded (always false when signed out).
  ready: boolean;
  // The ids fetch for this session failed (distinct from still loading).
  idsLoadFailed: boolean;
  isFavorite: (tutorId: string) => boolean;
  // Saves or unsaves at once; resolves false when the change failed and was rolled back.
  toggle: (tutorId: string) => Promise<boolean>;
  // Whether the viewer gets a heart for this tutor. Signed out it does (the
  // tap leads to sign-in); tutors, their own profile and an unknown role do not.
  canFavorite: (tutorId: string) => boolean;
  signedIn: boolean;
  // Refetches the saved ids (e.g. on focus); throws when that fails.
  reload: () => Promise<void>;
};

const FavoritesContext = createContext<FavoritesState | null>(null);
const NONE: ReadonlySet<string> = new Set();

// ids is null when the load for this key failed.
type Loaded = { key: string; ids: Set<string> | null };

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { session, sessionVersion, role, roleLoading, loading } = useAuth();
  const userId = session?.user.id ?? null;
  const enabled = !!userId && !loading && !roleLoading && role !== 'tutor';
  // Keyed by user and session version, so a sign-out or account switch drops
  // the previous user's ids and any response still in flight for them.
  const key = enabled ? `${userId}:${sessionVersion}` : null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const prevKey = useRef(key);
  if (prevKey.current !== key) {
    prevKey.current = key;
    setLoaded(null);
  }
  // The latest state, read synchronously by toggles fired in quick succession.
  const latest = useRef<Loaded | null>(null);
  const currentKey = useRef<string | null>(null);
  // Per tutor: the chain of writes (so they reach the server in tap order)
  // and the number of the newest toggle (only that one may roll back).
  const chains = useRef(new Map<string, Promise<void>>());
  const seqs = useRef(new Map<string, number>());
  const current = key && loaded?.key === key ? loaded : null;

  const commit = useCallback((next: Loaded) => {
    if (next.key !== currentKey.current) return;
    latest.current = next;
    setLoaded(next);
  }, []);

  const fetchIds = useCallback(
    async (forKey: string) => {
      try {
        const ids = new Set(await listFavoriteIds());
        // A toggle still being written would be overwritten by the older list.
        if (chains.current.size === 0) commit({ key: forKey, ids });
      } catch {
        commit({ key: forKey, ids: null });
      }
    },
    [commit],
  );

  useEffect(() => {
    currentKey.current = key;
    latest.current = null;
    chains.current = new Map();
    seqs.current = new Map();
    if (!key) return;
    void fetchIds(key);
  }, [key, fetchIds]);

  const reload = useCallback(async () => {
    if (key) await fetchIds(key);
  }, [key, fetchIds]);

  const toggle = useCallback(
    async (tutorId: string) => {
      const state = latest.current;
      if (!userId || !state?.ids || state.key !== currentKey.current) return false;
      const { key: forKey } = state;
      const on = !state.ids.has(tutorId);
      commit({ key: forKey, ids: toggleFavorite(state.ids, tutorId, on) });
      const seq = (seqs.current.get(tutorId) ?? 0) + 1;
      seqs.current.set(tutorId, seq);
      const write = (chains.current.get(tutorId) ?? Promise.resolve()).then(() =>
        on ? addFavorite(userId, tutorId) : removeFavorite(userId, tutorId),
      );
      const settled = write.then(
        () => true,
        () => false,
      );
      chains.current.set(tutorId, settled.then(() => undefined));
      const ok = await settled;
      if (seqs.current.get(tutorId) === seq) chains.current.delete(tutorId);
      // Only the newest toggle of this tutor decides; an older failure is
      // superseded by the write queued after it.
      if (ok || seqs.current.get(tutorId) !== seq) return true;
      const now = latest.current;
      if (now?.ids && now.key === forKey) commit({ key: forKey, ids: toggleFavorite(now.ids, tutorId, !on) });
      return false;
    },
    [userId, commit],
  );

  const ids = current?.ids ?? NONE;
  const idsLoadFailed = !!current && current.ids === null;
  const value = useMemo<FavoritesState>(
    () => ({
      ids,
      ready: !!current?.ids,
      idsLoadFailed,
      isFavorite: (tutorId) => ids.has(tutorId),
      toggle,
      canFavorite: (tutorId) => {
        if (loading) return false;
        if (!userId) return true;
        return !roleLoading && role !== 'tutor' && tutorId !== userId;
      },
      signedIn: !!userId,
      reload,
    }),
    [ids, current, idsLoadFailed, toggle, loading, userId, roleLoading, role, reload],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesState {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error('useFavorites must be used inside FavoritesProvider');
  return ctx;
}
