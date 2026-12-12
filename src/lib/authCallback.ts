// Reads a magic-link redirect (mifgash://login?code=...). Pure and import-free
// so `node --test` can load it.

export type AuthCallback = { code: string } | { error: string };

// null when the URL is not an auth callback for the login screen.
export function parseAuthCallback(url: string | null): AuthCallback | null {
  if (!url) return null;
  const match = /^mifgash:\/\/\/?login\/?(?:\?([^#]*))?(?:#(.*))?$/.exec(url);
  if (!match) return null;
  const query = new URLSearchParams(match[1] ?? '');
  const hash = new URLSearchParams(match[2] ?? '');
  const error = query.get('error_description') ?? hash.get('error_description');
  if (error) return { error };
  const code = query.get('code');
  return code ? { code } : null;
}
