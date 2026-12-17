// A heart tap before sign-in. Saved after the account is ready, then cleared.
// Session storage survives the redirect reload on web.

const KEY = 'mifgash.pendingFavorite';

let memory: string | null = null;

function readStored(): string | null {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage.getItem(KEY);
  } catch {
    // Private mode or native.
  }
  return memory;
}

export function rememberPendingFavorite(tutorId: string): void {
  memory = tutorId;
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(KEY, tutorId);
  } catch {
    // See readStored.
  }
}

export function readPendingFavorite(): string | null {
  return readStored();
}

export function clearPendingFavorite(): void {
  memory = null;
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(KEY);
  } catch {
    // See readStored.
  }
}
