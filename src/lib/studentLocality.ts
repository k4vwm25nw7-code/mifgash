import { parseStoredLocality, STUDENT_LOCALITY_KEY } from './domain';

// The student's locality for search, remembered on this device. Web keeps it
// in localStorage; studentLocality.native.ts uses AsyncStorage. Call only from
// effects and handlers (static rendering has no window).
export async function loadStudentLocality(): Promise<number | null> {
  try {
    return parseStoredLocality(window.localStorage.getItem(STUDENT_LOCALITY_KEY));
  } catch {
    return null;
  }
}

// null forgets it.
export async function saveStudentLocality(id: number | null): Promise<void> {
  try {
    if (id === null) window.localStorage.removeItem(STUDENT_LOCALITY_KEY);
    else window.localStorage.setItem(STUDENT_LOCALITY_KEY, String(id));
  } catch {
    // Storage can be unavailable (private mode, quota); the choice then lasts this session only.
  }
}
