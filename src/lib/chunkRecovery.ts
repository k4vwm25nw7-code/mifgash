const CHUNK_RELOAD_KEY = 'mifgash.chunk-reload';

let recoveryActive = false;
let onChunkFailed: (() => void) | null = null;

export function isChunkLoadError(error: unknown): boolean {
  if (error instanceof Error) {
    return error.name === 'AsyncRequireError' || /Loading module .* failed/.test(error.message);
  }
  return typeof error === 'string' && /Loading module .* failed/.test(error);
}

export function setChunkFailedHandler(handler: (() => void) | null): void {
  onChunkFailed = handler;
}

export function clearChunkReloadGuard(): void {
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_KEY);
  } catch {
    // Blocked storage: the reload guard may not reset between visits.
  }
}

export function chunkReloadAlreadyTried(): boolean {
  try {
    return !!sessionStorage.getItem(CHUNK_RELOAD_KEY);
  } catch {
    return true;
  }
}

function handleChunkFailure(): void {
  if (recoveryActive) return;
  if (chunkReloadAlreadyTried()) {
    recoveryActive = true;
    onChunkFailed?.();
    return;
  }
  recoveryActive = true;
  try {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
  } catch {
    // Ignore: still reload once below.
  }
  window.location.reload();
}

/** Listens for lazy chunk load failures (unhandled rejections / script errors). */
export function attachChunkLoadRecovery(): () => void {
  const onRejection = (event: PromiseRejectionEvent) => {
    if (!isChunkLoadError(event.reason)) return;
    event.preventDefault();
    handleChunkFailure();
  };
  const onError = (event: ErrorEvent) => {
    if (!isChunkLoadError(event.error ?? event.message)) return;
    event.preventDefault();
    handleChunkFailure();
  };
  window.addEventListener('unhandledrejection', onRejection);
  window.addEventListener('error', onError);
  return () => {
    window.removeEventListener('unhandledrejection', onRejection);
    window.removeEventListener('error', onError);
  };
}

export function recoverFromChunkError(): void {
  handleChunkFailure();
}