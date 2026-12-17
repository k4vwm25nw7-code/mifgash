// One-shot confirmation notices ("saved", "lesson cancelled", "account deleted")
// hide themselves after this long. Ongoing state banners never use it.
export const NOTICE_AUTO_HIDE_MS = 10_000;

// Low-stakes undos (remove a favorite, hide a weekly hour) stay this long.
// Cancel, decline and anything that sends email keep their confirm.
export const UNDO_MS = 5_000;

// Calls `hide` once after `ms`; the returned function cancels it (call on unmount).
export function scheduleAutoHide(hide: () => void, ms: number = NOTICE_AUTO_HIDE_MS): () => void {
  const timer = setTimeout(hide, ms);
  return () => clearTimeout(timer);
}
