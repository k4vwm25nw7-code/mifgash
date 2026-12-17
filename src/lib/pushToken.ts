// This device's Expo push token. Native saves it after a successful RPC and
// removes that same token on sign-out. Web never calls this.

const EXPO_PUSH_TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/;

export function isExpoPushToken(token: unknown): token is string {
  return typeof token === 'string' && EXPO_PUSH_TOKEN.test(token);
}

export type PushPlatform = 'ios' | 'android';

export function pushPlatform(os: string): PushPlatform | null {
  return os === 'ios' || os === 'android' ? os : null;
}

// Remember a token only after it matches the column check, so sign-out does
// not try to delete a value the server would have rejected.
export function tokenAfterSave(token: unknown): string | null {
  return isExpoPushToken(token) ? token : null;
}

// Sign-out deletes the saved token once. The next state is always empty, so a
// second sign-out does not delete again.
export function tokenToRemove(saved: string | null): { remove: string | null; next: null } {
  return { remove: saved && isExpoPushToken(saved) ? saved : null, next: null };
}
