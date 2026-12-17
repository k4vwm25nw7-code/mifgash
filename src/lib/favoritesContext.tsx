import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { addFavorite, listFavoriteIds, removeFavorite } from './api';
import { useAuth } from './auth';
import { useFamily } from './family';
import { toggleFavorite } from './favorites';
import { clearPendingFavorite, readPendingFavorite } from './pendingFavorite';

type FavoritesState = {
  ids: ReadonlySet<string>;
  // The selected profile's saved ids are loaded (always false when signed out).
  ready: boolean;
  // The ids fetch for this session failed (distinct from still loading).
  idsLoadFailed: boolean;
  isFavorite: (tutorId: string) => boolean;
  // Saves or unsaves at once; resolves false when the change failed and was rolled back.
  toggle: (tutorId: string) => Promise<boolean>;
  // Set after a favorite was removed, until the 5s undo expires or is used.
  undoTutorId: string | null;
  undoFavorite: () => Promise<void>;
  dismissFavoriteUndo: () => void;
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
  const family = useFamily();
  const userId = session?.user.id ?? null;
  const selectedId = family.selectedId;
  const familyReady = !!userId && !family.loading && !family.failed && !!selectedId;
  const enabled = familyReady && !loading && !roleLoading && role !== 'tutor';
  // Keyed by user, session version and selected profile so sign-out, account
  // switch or profile switch drops stale ids and in-flight responses.
  const key = enabled ? `${userId}:${sessionVersion}:${selectedId}` : null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [undo, setUndo] = useState<{ tutorId: string; key: string } | null>(null);
  const prevKey = useRef(key);
  if (prevKey.current !== key) {
    prevKey.current = key;
    setLoaded(null);
    setUndo(null);
  }
  // The latest state, read synchronously by toggles fired in quick succession.
  const latest = useRef<Loaded | null>(null);
  const currentKey = useRef<string | null>(null);
  const profileId = useRef<string | null>(null);
  // Per tutor: the chain of writes (so they reach the server in tap order)
  // and the number of the newest toggle (only that one may roll back).
  const chains = useRef(new Map<string, Promise<void>>());
  const seqs = useRef(new Map<string, number>());
  const savingFavorite = useRef<string | null>(null);
  const current = key && loaded?.key === key ? loaded : null;

  const commit = useCallback((next: Loaded) => {
    if (next.key !== currentKey.current) return;
    latest.current = next;
    setLoaded(next);
  }, []);

  const fetchIds = useCallback(
    async (forKey: string, forProfile: string) => {
      try {
        const ids = new Set(await listFavoriteIds(forProfile));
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
    profileId.current = enabled ? selectedId : null;
    latest.current = null;
    chains.current = new Map();
    seqs.current = new Map();
    if (!key || !selectedId) return;
    void fetchIds(key, selectedId);
  }, [key, selectedId, enabled, fetchIds]);

  const reload = useCallback(async () => {
    const pid = profileId.current;
    if (key && pid) await fetchIds(key, pid);
  }, [key, fetchIds]);

  const toggle = useCallback(
    async (tutorId: string) => {
      const state = latest.current;
      const pid = profileId.current;
      if (!pid || !state?.ids || state.key !== currentKey.current) return false;
      const { key: forKey } = state;
      const on = !state.ids.has(tutorId);
      commit({ key: forKey, ids: toggleFavorite(state.ids, tutorId, on) });
      const seq = (seqs.current.get(tutorId) ?? 0) + 1;
      seqs.current.set(tutorId, seq);
      const write = (chains.current.get(tutorId) ?? Promise.resolve()).then(() =>
        on ? addFavorite(pid, tutorId) : removeFavorite(pid, tutorId),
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
      if (!ok || seqs.current.get(tutorId) !== seq) {
        if (!ok && seqs.current.get(tutorId) === seq) {
          const now = latest.current;
          if (now?.ids && now.key === forKey) commit({ key: forKey, ids: toggleFavorite(now.ids, tutorId, !on) });
          if (!on) setUndo((current) => (current?.tutorId === tutorId ? null : current));
        }
        return ok || seqs.current.get(tutorId) !== seq;
      }
      if (on) setUndo((current) => (current?.tutorId === tutorId ? null : current));
      else setUndo({ tutorId, key: forKey });
      return true;
    },
    [commit],
  );

  // A heart tapped while signed out is saved once this profile's ids are loaded.
  useEffect(() => {
    if (role === 'tutor') {
      clearPendingFavorite();
      return;
    }
    if (!enabled || !key || loaded?.key !== key || !loaded.ids) return;
    const id = readPendingFavorite();
    if (!id) return;
    if (id === userId || loaded.ids.has(id)) {
      clearPendingFavorite();
      return;
    }
    if (savingFavorite.current === id) return;
    savingFavorite.current = id;
    void toggle(id).finally(() => {
      savingFavorite.current = null;
      clearPendingFavorite();
    });
  }, [role, enabled, key, loaded, userId, toggle]);

  const dismissFavoriteUndo = useCallback(() => setUndo(null), []);
  const undoFavorite = useCallback(async () => {
    const pending = undo;
    if (!pending || pending.key !== currentKey.current) {
      setUndo(null);
      return;
    }
    setUndo(null);
    await toggle(pending.tutorId);
  }, [toggle, undo]);

  const ids = current?.ids ?? NONE;
  const idsLoadFailed = !!current && current.ids === null;
  const value = useMemo<FavoritesState>(
    () => ({
      ids,
      ready: !!current?.ids,
      idsLoadFailed,
      isFavorite: (tutorId) => ids.has(tutorId),
      toggle,
      undoTutorId: undo && undo.key === key ? undo.tutorId : null,
      undoFavorite,
      dismissFavoriteUndo,
      canFavorite: (tutorId) => {
        if (loading) return false;
        if (!userId) return true;
        if (roleLoading || role === 'tutor' || tutorId === userId) return false;
        return familyReady;
      },
      signedIn: !!userId,
      reload,
    }),
    [ids, current, idsLoadFailed, toggle, undo, key, undoFavorite, dismissFavoriteUndo, loading, userId, roleLoading, role, familyReady, reload],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesState {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error('useFavorites must be used inside FavoritesProvider');
  return ctx;
}