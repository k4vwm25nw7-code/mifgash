import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';

import { parseAuthCallback } from './authCallback';
import { getSupabase } from './supabase';

// Exchanges the code from a mifgash://login link for a session. Returns a
// Hebrew error to show, or null.
export function useMagicLinkCallback(): string | null {
  const callback = parseAuthCallback(Linking.useURL());
  const code = callback && 'code' in callback ? callback.code : null;
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!code) return;
    getSupabase()
      .auth.exchangeCodeForSession(code)
      .then(({ error }) => setFailed(error ? code : null))
      .catch(() => setFailed(code));
  }, [code]);
  if (callback && 'error' in callback) return 'הקישור לא תקין או שפג תוקפו. אפשר לבקש קישור חדש.';
  if (code && failed === code) return 'לא הצלחנו להתחבר. יש לפתוח את הקישור באותו מכשיר שבו ביקשתם אותו.';
  return null;
}
