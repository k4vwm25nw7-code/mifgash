import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { getMyRole, type Role } from './api';
import { syncPushIfGranted, unregisterPush } from './push';
import { getSupabase } from './supabase';

type AuthState = {
  loading: boolean;
  session: Session | null;
  sessionVersion: number;
  // null while signed out, while roleLoading, or when the lookup failed.
  role: Role | null;
  // Admin rights by the is_admin() rule; a tutor may also be an admin.
  isAdmin: boolean;
  roleLoading: boolean;
  refreshRole: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

// The same account can sign out and back in while its old role lookup is pending.
type SessionState = { session: Session | null; version: number };
type FetchedRole = { version: number; role: Role | null; isAdmin: boolean };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [{ session, version }, setSession] = useState<SessionState>({ session: null, version: 0 });
  const [fetchedRole, setFetchedRole] = useState<FetchedRole | null>(null);
  const currentSession = useRef<SessionState>({ session: null, version: 0 });
  const latestLookup = useRef(0);
  const userId = session?.user.id ?? null;
  const current = userId && fetchedRole?.version === version ? fetchedRole : null;

  const updateSession = useCallback((next: Session | null) => {
    const previous = currentSession.current;
    const changedUser = previous.session?.user.id !== next?.user.id;
    const nextState = { session: next, version: previous.version + (changedUser ? 1 : 0) };
    currentSession.current = nextState;
    if (changedUser) setFetchedRole(null);
    setSession(nextState);
  }, []);

  useEffect(() => {
    const { data } = getSupabase().auth.onAuthStateChange((_event, next) => {
      updateSession(next);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, [updateSession]);

  const loadRole = useCallback(async (forUser: string, forVersion: number) => {
    if (currentSession.current.version !== forVersion) return;
    const lookup = ++latestLookup.current;
    let role: Role | null = null;
    let isAdmin = false;
    try {
      ({ role, isAdmin } = await getMyRole(forUser));
    } catch {
      role = null;
      isAdmin = false;
    }
    if (currentSession.current.version === forVersion && latestLookup.current === lookup) {
      setFetchedRole({ version: forVersion, role, isAdmin });
    }
  }, []);

  useEffect(() => {
    if (userId) loadRole(userId, version);
  }, [userId, version, loadRole]);

  useEffect(() => {
    // Permission was already decided. Asking again belongs on a booking or the profile row.
    if (userId) void syncPushIfGranted();
  }, [userId]);

  const refreshRole = useCallback(async () => {
    if (userId) await loadRole(userId, version);
  }, [userId, version, loadRole]);

  const signOut = useCallback(async () => {
    // Needs the session, so it runs before it is cleared.
    await unregisterPush();
    updateSession(null);
    // Local scope clears this device's session even when offline. The app has
    // already dropped the session, so a failure here has nothing to show.
    try {
      await getSupabase().auth.signOut({ scope: 'local' });
    } catch {}
  }, [updateSession]);

  const role = current?.role ?? null;
  const isAdmin = current?.isAdmin ?? false;
  const roleLoading = !!userId && !current;
  const value = useMemo<AuthState>(
    () => ({ loading, session, sessionVersion: version, role, isAdmin, roleLoading, refreshRole, signOut }),
    [loading, session, version, role, isAdmin, roleLoading, refreshRole, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
