import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseStoredLocality, STUDENT_LOCALITY_KEY } from './domain';

export async function loadStudentLocality(): Promise<number | null> {
  try {
    return parseStoredLocality(await AsyncStorage.getItem(STUDENT_LOCALITY_KEY));
  } catch {
    return null;
  }
}

export async function saveStudentLocality(id: number | null): Promise<void> {
  try {
    if (id === null) await AsyncStorage.removeItem(STUDENT_LOCALITY_KEY);
    else await AsyncStorage.setItem(STUDENT_LOCALITY_KEY, String(id));
  } catch {
    // The choice then lasts this session only.
  }
}
