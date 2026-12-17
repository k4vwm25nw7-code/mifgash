// Set when a phone sign-up in this tab still owes a name. Session storage
// survives a refresh; a module variable covers native, where it is missing.

const KEY = 'mifgash.signupName';

let memory: string | null = null;
const listeners = new Set<() => void>();

function readStored(): string | null {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage.getItem(KEY);
  } catch {
    // Private mode or native: the module value is enough for this session.
  }
  return memory;
}

function writeStored(userId: string | null): void {
  memory = userId;
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (userId) sessionStorage.setItem(KEY, userId);
    else sessionStorage.removeItem(KEY);
  } catch {
    // See readStored.
  }
}

function emit(): void {
  for (const listener of listeners) listener();
}

export function armSignupName(userId: string): void {
  writeStored(userId);
  emit();
}

export function clearSignupName(): void {
  writeStored(null);
  emit();
}

export function signupNameArmed(userId: string | null): boolean {
  return !!userId && readStored() === userId;
}

export function subscribeSignupName(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
