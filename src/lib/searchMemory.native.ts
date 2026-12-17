import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  parseRememberedFilters,
  SEARCH_FILTERS_KEY,
  serializeRememberedFilters,
  type RememberedFilters,
  type TutorFilters,
} from './domain';

export async function loadSearchFilters(): Promise<RememberedFilters> {
  try {
    return parseRememberedFilters(await AsyncStorage.getItem(SEARCH_FILTERS_KEY));
  } catch {
    return {};
  }
}

export async function saveSearchFilters(q: TutorFilters): Promise<void> {
  try {
    const raw = serializeRememberedFilters(q);
    if (raw === null) await AsyncStorage.removeItem(SEARCH_FILTERS_KEY);
    else await AsyncStorage.setItem(SEARCH_FILTERS_KEY, raw);
  } catch {
    // The filters then last this session only.
  }
}
