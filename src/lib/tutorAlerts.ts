// Saved new-tutor alert filters and Hebrew summaries. Import-free for unit tests.

import type { Domain, TeachingMode, TutorFilters } from './domain.ts';
import { DOMAINS, pickSummary } from './domain.ts';

export type TutorAlertRow = {
  id: string;
  domain?: Domain | null;
  subjects?: string[] | null;
  levels?: string[] | null;
  locality?: number | null;
  mode?: TeachingMode | null;
  max_price?: number | null;
  active?: boolean;
  created_at?: string;
};

export type TutorAlertInsert = {
  domain?: Domain;
  subjects?: string[];
  levels?: string[];
  locality?: number;
  mode?: TeachingMode;
  max_price?: number;
};

// Browse filters without day / week / sort (not stored on alerts).
export function browseQueryToAlertPayload(q: TutorFilters & { day?: string }): TutorAlertInsert {
  const payload: TutorAlertInsert = {};
  if (q.domain) payload.domain = q.domain;
  if (q.subjects?.length) payload.subjects = q.subjects;
  if (q.levels?.length) payload.levels = q.levels;
  if (q.locality !== undefined) payload.locality = q.locality;
  if (q.mode) payload.mode = q.mode;
  if (q.maxPrice !== undefined) payload.max_price = q.maxPrice;
  return payload;
}

export function hasStorableAlertPayload(q: TutorFilters & { day?: string }): boolean {
  return Object.keys(browseQueryToAlertPayload(q)).length > 0;
}

const MODE_LABELS: Record<TeachingMode, string> = {
  online: 'אונליין בלבד',
  in_person: 'פרונטלי בלבד',
  at_home: 'בבית בעל המקצוע',
};

export function priceSummary(maxPrice: number | null | undefined): string {
  return maxPrice == null ? '' : `עד ₪${maxPrice}`;
}

export function alertSummary(alert: TutorAlertRow, localityName?: string | null): string {
  const parts: string[] = [];
  if (alert.domain) parts.push(DOMAINS[alert.domain]);
  if (alert.subjects?.length) parts.push(pickSummary(alert.subjects));
  if (alert.levels?.length) parts.push(pickSummary(alert.levels));
  if (alert.locality != null) {
    parts.push(localityName ? `ב${localityName}` : 'ביישוב שנבחר');
  }
  if (alert.mode) parts.push(MODE_LABELS[alert.mode]);
  const price = priceSummary(alert.max_price);
  if (price) parts.push(price);
  return parts.length ? parts.join(' · ') : 'סינון שמור';
}

export const ALERT_LIMIT_MESSAGE = 'אפשר לשמור עד חמש התראות.';
export const ALERT_SAVED_MESSAGE = 'התראה נשמרה. נשלח מייל על כל פרופיל מורה חדש שמתאים.';
export const ALERT_ERROR_MESSAGE = 'לא ניתן לשמור את ההתראה. נסו שוב.';
