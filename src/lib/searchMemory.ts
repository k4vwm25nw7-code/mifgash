import {
  parseRememberedFilters,
  parseRememberedSort,
  SEARCH_FILTERS_KEY,
  serializeRememberedFilters,
  type RememberedFilters,
  type TutorFilters,
  type TutorSort,
} from './domain';

export type StoredSearch = { filters: RememberedFilters; sort: TutorSort | null };

// The last search filters, remembered on this device. Web keeps them in
// localStorage; searchMemory.native.ts uses AsyncStorage. Call only from
// effects and handlers (static rendering has no window).
export async function loadSearchFilters(): Promise<StoredSearch> {
  try {
    const raw = window.localStorage.getItem(SEARCH_FILTERS_KEY);
    return { filters: parseRememberedFilters(raw), sort: parseRememberedSort(raw) };
  } catch {
    return { filters: {}, sort: null };
  }
}

// Filters with nothing worth keeping forget the entry. The sort is stored with them.
export async function saveSearchFilters(q: TutorFilters, sort: TutorSort): Promise<void> {
  try {
    const raw = serializeRememberedFilters(q, sort);
    if (raw === null) window.localStorage.removeItem(SEARCH_FILTERS_KEY);
    else window.localStorage.setItem(SEARCH_FILTERS_KEY, raw);
  } catch {
    // Storage can be unavailable (private mode, quota); the filters then last this session only.
  }
}
