import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { getMyAccount, type Account } from './api';
import { useAuth } from './auth';
import { ownStudentProfileId } from './domain';

type AccountState = {
  // True until the signed-in user's account has loaded (or failed to).
  loading: boolean;
  failed: boolean;
  // The login's rows: its own member row and the student profiles RLS shows it.
  account: Account | null;
  // The signed-in user's own student profile: lessons, favorites and reviews
  // are kept under it.
  profileId: string | null;
  refresh: () => Promise<void>;
};

const AccountContext = createContext<AccountState | null>(null);

// Results carry the user they were loaded for, so another account never
// shows after switching users.
type Loaded = { userId: string; account: Account | null };

export function AccountProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const latest = useRef(0);

  const load = useCallback(async (forUser: string) => {
    const request = ++latest.current;
    let account: Account | null = null;
    try {
      account = await getMyAccount(forUser);
    } catch {
      account = null;
    }
    if (request === latest.current) setLoaded({ userId: forUser, account });
  }, []);

  useEffect(() => {
    if (userId) load(userId);
  }, [userId, load]);

  const refresh = useCallback(async () => {
    if (userId) await load(userId);
  }, [userId, load]);

  const current = userId && loaded?.userId === userId ? loaded : null;
  const account = current?.account ?? null;
  const profileId = account ? ownStudentProfileId(account) : null;
  const loading = !!userId && !current;
  const failed = !!current && !current.account;
  const value = useMemo<AccountState>(
    () => ({ loading, failed, account, profileId, refresh }),
    [loading, failed, account, profileId, refresh],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountState {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('useAccount must be used inside AccountProvider');
  return ctx;
}
