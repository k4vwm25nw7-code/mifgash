import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { getMyFamily, type Family, type FamilyRole, type StudentProfile } from './api';
import { useAuth } from './auth';

type FamilyState = {
  // True until the signed-in user's family has loaded (or failed to).
  loading: boolean;
  failed: boolean;
  family: Family | null;
  role: FamilyRole | null;
  // The profiles the caller may see: all of a parent's, a child's own.
  profiles: StudentProfile[];
  selectedId: string | null;
  select: (id: string) => void;
  refresh: () => Promise<void>;
};

const FamilyContext = createContext<FamilyState | null>(null);

// Results carry the user they were loaded for, so another account's family
// never shows after switching users.
type Loaded = { userId: string; family: Family | null };

export function FamilyProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [selected, setSelected] = useState<{ userId: string; id: string } | null>(null);
  const latest = useRef(0);

  const load = useCallback(async (forUser: string) => {
    const request = ++latest.current;
    let family: Family | null = null;
    try {
      family = await getMyFamily(forUser);
    } catch {
      family = null;
    }
    if (request === latest.current) setLoaded({ userId: forUser, family });
  }, []);

  useEffect(() => {
    if (userId) load(userId);
  }, [userId, load]);

  const refresh = useCallback(async () => {
    if (userId) await load(userId);
  }, [userId, load]);

  const select = useCallback((id: string) => {
    if (userId) setSelected({ userId, id });
  }, [userId]);

  const current = userId && loaded?.userId === userId ? loaded : null;
  const family = current?.family ?? null;
  const profiles = family?.profiles ?? [];
  const chosen = selected?.userId === userId ? selected.id : null;
  const selectedId =
    profiles.find((p) => p.id === chosen)?.id ?? family?.me?.student_profile_id ?? profiles[0]?.id ?? null;

  return (
    <FamilyContext.Provider
      value={{
        loading: !!userId && !current,
        failed: !!current && !current.family,
        family,
        role: family?.me?.role ?? null,
        profiles,
        selectedId,
        select,
        refresh,
      }}>
      {children}
    </FamilyContext.Provider>
  );
}

export function useFamily(): FamilyState {
  const ctx = useContext(FamilyContext);
  if (!ctx) throw new Error('useFamily must be used inside FamilyProvider');
  return ctx;
}
