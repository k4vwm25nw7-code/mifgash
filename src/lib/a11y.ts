// Touch and type-scale rules shared by the screens. Import-free so node tests can load it.

/** WCAG 2.5.5 / platform HIG minimum for a control's touch target. */
export const MIN_TOUCH = 44;

// The week grid's hour row. At the default font size the row stays 28px, which
// already clears a 16px line. Larger system text grows the row with it, capped
// so a lesson week does not become a single hour.
export const CALENDAR_HOUR_MIN = 28;
export const CALENDAR_HOUR_LINE = 16;
const CALENDAR_FONT_CAP = 2.5;

export function calendarHourHeight(fontScale: number): number {
  const scale = Math.min(Math.max(fontScale, 1), CALENDAR_FONT_CAP);
  return Math.max(CALENDAR_HOUR_MIN, Math.round(CALENDAR_HOUR_LINE * scale));
}
