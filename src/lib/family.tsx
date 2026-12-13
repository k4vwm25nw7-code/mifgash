import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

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

// One shared empty list, so consumers' dependencies stay stable without a family.
const NO_PROFILES: StudentProfile[] = [];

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
  const profiles = family?.profiles ?? NO_PROFILES;
  const chosen = selected?.userId === userId ? selected.id : null;
  const selectedId =
    profiles.find((p) => p.id === chosen)?.id ?? family?.me?.student_profile_id ?? profiles[0]?.id ?? null;

  const loading = !!userId && !current;
  const failed = !!current && !current.family;
  const role = family?.me?.role ?? null;
  const value = useMemo<FamilyState>(
    () => ({ loading, failed, family, role, profiles, selectedId, select, refresh }),
    [loading, failed, family, role, profiles, selectedId, select, refresh],
  );

  return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>;
}

export function useFamily(): FamilyState {
  const ctx = useContext(FamilyContext);
  if (!ctx) throw new Error('useFamily must be used inside FamilyProvider');
  return ctx;
}
