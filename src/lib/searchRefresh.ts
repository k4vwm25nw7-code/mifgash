// Search keeps the last result on screen. A new load replaces it; a failed
// reload must not wipe a list the viewer is already looking at.

export const SEARCH_PULL_PX = 72;

// A downward pull that starts at the top of the list reloads prices and the rest.
export function pullRefreshesSearch(atTop: boolean, deltaY: number): boolean {
  return atTop && deltaY >= SEARCH_PULL_PX;
}

export function searchResultOnFailure<Q, T extends { query: Q; tutors?: readonly unknown[] }>(
  prev: T | null,
  query: Q,
): T | { query: Q } {
  if (prev && prev.query === query && prev.tutors) return prev;
  return { query };
}
