import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  parseRememberedFilters,
  parseRememberedSort,
  SEARCH_FILTERS_KEY,
  serializeRememberedFilters,
  type TutorFilters,
  type TutorSort,
} from './domain';

import type { StoredSearch } from './searchMemory';

export type { StoredSearch } from './searchMemory';

export async function loadSearchFilters(): Promise<StoredSearch> {
  try {
    const raw = await AsyncStorage.getItem(SEARCH_FILTERS_KEY);
    return { filters: parseRememberedFilters(raw), sort: parseRememberedSort(raw) };
  } catch {
    return { filters: {}, sort: null };
  }
}

export async function saveSearchFilters(q: TutorFilters, sort: TutorSort): Promise<void> {
  try {
    const raw = serializeRememberedFilters(q, sort);
    if (raw === null) await AsyncStorage.removeItem(SEARCH_FILTERS_KEY);
    else await AsyncStorage.setItem(SEARCH_FILTERS_KEY, raw);
  } catch {
    // The filters then last this session only.
  }
}
