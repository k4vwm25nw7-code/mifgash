// Canonical Hebrew labels for one action. Screens import these instead of
// inventing a second wording. Import-free so node tests can load it.
// tests/unit/uiConsistency.test.ts fails when a retired wording returns.

export const ACTION = {
  findPros: 'חיפוש בעלי מקצוע',
  backHome: 'חזרה לעמוד הבית',
  copyLink: 'העתקת קישור',
  retry: 'נסו שוב',
} as const;

// `avoid` entries are older labels for the same action. They must not appear
// in UI source outside this file.
export const RETIRED_ACTION_LABELS: readonly { use: string; avoid: readonly string[] }[] = [
  { use: ACTION.findPros, avoid: ['מציאת בעל מקצוע', 'לחיפוש בעלי מקצוע'] },
  { use: ACTION.backHome, avoid: ['חזרה לדף הבית'] },
  { use: ACTION.copyLink, avoid: ['העתקת קישור לעמוד', 'העתקת הקישור'] },
  { use: ACTION.retry, avoid: ['נסה שוב', 'נסי שוב', 'נסו שנית'] },
];
