import {
  parseRememberedFilters,
  SEARCH_FILTERS_KEY,
  serializeRememberedFilters,
  type RememberedFilters,
  type TutorFilters,
} from './domain';

// The last search filters, remembered on this device. Web keeps them in
// localStorage; searchMemory.native.ts uses AsyncStorage. Call only from
// effects and handlers (static rendering has no window).
export async function loadSearchFilters(): Promise<RememberedFilters> {
  try {
    return parseRememberedFilters(window.localStorage.getItem(SEARCH_FILTERS_KEY));
  } catch {
    return {};
  }
}

// Filters with nothing worth keeping forget the entry.
export async function saveSearchFilters(q: TutorFilters): Promise<void> {
  try {
    const raw = serializeRememberedFilters(q);
    if (raw === null) window.localStorage.removeItem(SEARCH_FILTERS_KEY);
    else window.localStorage.setItem(SEARCH_FILTERS_KEY, raw);
  } catch {
    // Storage can be unavailable (private mode, quota); the filters then last this session only.
  }
}
