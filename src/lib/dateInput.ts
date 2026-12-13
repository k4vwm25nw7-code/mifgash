import { addDays } from './domain.ts';

// "YYYY-MM-DD" -> "DD/MM/YYYY" for display; empty when not a full ISO day.
export function isoToDisplay(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

// "DD/MM/YYYY" -> "YYYY-MM-DD" when a real calendar date; else null.
export function displayToIso(display: string): string | null {
  const m = display.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return addDays(iso, 0) === iso ? iso : null;
}

// Keeps digits only and inserts slashes while typing (max DD/MM/YYYY).
export function maskDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}
// Sent to the screen for incomplete or invalid input, so parseDay rejects it instead of reading "no date".
export const INVALID_DATE_INPUT = 'invalid';

// Masked "DD/MM/YYYY" text -> ISO day, '' when empty, else INVALID_DATE_INPUT.
export function maskedToValue(masked: string): string {
  return displayToIso(masked) ?? (masked ? INVALID_DATE_INPUT : '');
}

// A web date input reports '' while partially filled; badInput tells it apart from an empty field.
export function webDateValue(value: string, badInput: boolean | undefined): string {
  return badInput ? INVALID_DATE_INPUT : value;
}
