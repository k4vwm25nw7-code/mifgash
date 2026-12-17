import { File, Paths } from 'expo-file-system';
import { Share } from 'react-native';

import type { CalendarSave } from './calendarFile';

export type { CalendarSave } from './calendarFile';

// Native: write the .ics into the cache and open the system share sheet.
export async function saveCalendarFile(filename: string, body: string): Promise<CalendarSave> {
  try {
    const file = new File(Paths.cache, filename);
    file.create({ overwrite: true });
    await file.write(body);
    const result = await Share.share({ title: 'הוספה ליומן', url: file.uri, message: 'הוספה ליומן' });
    return result.action === Share.dismissedAction ? 'dismissed' : 'saved';
  } catch {
    return 'failed';
  }
}
