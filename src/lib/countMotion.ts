// How a result count moves from one number to the next. Pure: the component
// ticks only when these say so, and crossfades otherwise (including reduced motion).

export const COUNT_TICK_MS = 36;
export const COUNT_TICK_MAX = 12;

export type CountSnapshot = { count: number; text: string };

// "נמצאו 12 מורים" and "נמצאו 3 מורים" share a template; "נמצא מורה אחד" does not.
export function countTemplate(text: string): string {
  return text.replace(/\d+/g, '#');
}

// Intermediate values, ending on `to`. At most COUNT_TICK_MAX steps so a jump
// from 2 to 80 does not take two seconds. Empty when there is nothing to play.
export function countTickSteps(from: number, to: number, max = COUNT_TICK_MAX): number[] {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return [];
  const steps = Math.min(Math.abs(to - from), max);
  const values: number[] = [];
  for (let i = 1; i <= steps; i++) {
    const value = Math.round(from + ((to - from) * i) / steps);
    if (values[values.length - 1] !== value) values.push(value);
  }
  if (values[values.length - 1] !== to) values.push(to);
  return values;
}

export function textWithCount(text: string, count: number): string {
  return text.replace(/\d+/, String(count));
}

// Tick only when both sides are counts in the same phrase. A phrase change
// (one result, none, or the loading label) crossfades instead. Reduced motion
// always crossfades.
export function canTickCount(
  from: CountSnapshot | null,
  to: CountSnapshot | null,
  reducedMotion: boolean,
): boolean {
  if (reducedMotion || !from || !to) return false;
  if (from.count === to.count) return false;
  return countTemplate(from.text) === countTemplate(to.text);
}

// Search keeps the last non-empty label on screen while the next query loads,
// and drops it when the new result is an empty list. `incoming` is null while
// the request is in flight.
export function nextCountSnapshot(
  current: CountSnapshot | null,
  incoming: CountSnapshot | null,
  clear: boolean,
): CountSnapshot | null {
  if (clear) return null;
  return incoming ?? current;
}
