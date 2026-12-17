import { CALENDAR_FILENAME } from './calendar';

export type CalendarSave = 'saved' | 'dismissed' | 'failed';

// Web: download the .ics file. Call only from a press handler.
export async function saveCalendarFile(_filename: string, body: string): Promise<CalendarSave> {
  try {
    const blob = new Blob([body], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = CALENDAR_FILENAME;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return 'saved';
  } catch {
    return 'failed';
  }
}
