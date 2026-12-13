// Native: lazy route chunks are bundled; no deploy-mismatch recovery.
export function isChunkLoadError(_error: unknown): boolean {
  return false;
}

export function setChunkFailedHandler(_handler: (() => void) | null): void {}

export function clearChunkReloadGuard(): void {}

export function chunkReloadAlreadyTried(): boolean {
  return false;
}

export function attachChunkLoadRecovery(): () => void {
  return () => {};
}

export function recoverFromChunkError(): void {}