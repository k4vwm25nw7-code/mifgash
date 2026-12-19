// Saved new-tutor alert filters and Hebrew summaries. Import-free for unit tests.

import type { Domain, TeachingMode, TutorFilters, TutorGender } from './domain.ts';
import {
  bagrutUnitFilterChipLabel,
  bidiPlaceName,
  DOMAINS,
  GENDER_LABELS,
  hasGenderFilter,
  pickSummary,
  pruneBagrutUnits,
  selectedModes,
  teachingModesSummary,
} from './domain.ts';

export type TutorAlertRow = {
  id: string;
  domain?: Domain | null;
  subjects?: string[] | null;
  levels?: string[] | null;
  locality?: number | null;
  mode?: TeachingMode | null;
  modes?: TeachingMode[] | null;
  max_price?: number | null;
  gender?: TutorGender | null;
  bagrut_units?: string[] | null;
  active?: boolean;
  created_at?: string;
};

export type TutorAlertInsert = {
  domain?: Domain;
  subjects?: string[];
  levels?: string[];
  locality?: number;
  mode?: TeachingMode;
  modes?: TeachingMode[];
  max_price?: number;
  gender?: TutorGender;
  bagrut_units?: string[];
};

// Saved rows store one `mode`. New rows with several locations store `modes` and leave `mode` empty.
export function alertModes(alert: {
  mode?: TeachingMode | null;
  modes?: readonly TeachingMode[] | null;
}): TeachingMode[] | undefined {
  return selectedModes(alert.modes?.length ? alert.modes : alert.mode);
}

// Browse filters without day / week / sort (not stored on alerts). Gender and
// bagrut units are kept only where browse applies them.
export function browseQueryToAlertPayload(q: TutorFilters & { day?: string }): TutorAlertInsert {
  const payload: TutorAlertInsert = {};
  if (q.domain) payload.domain = q.domain;
  if (q.subjects?.length) payload.subjects = q.subjects;
  if (q.levels?.length) payload.levels = q.levels;
  const units = pruneBagrutUnits(q.units, q.subjects ?? [], q.levels ?? []);
  if (units) payload.bagrut_units = units;
  if (q.locality !== undefined) payload.locality = q.locality;
  const modes = selectedModes(q.mode);
  if (modes?.length === 1) payload.mode = modes[0];
  else if (modes && modes.length > 1) payload.modes = modes;
  if (q.gender && hasGenderFilter(q.domain)) payload.gender = q.gender;
  if (q.maxPrice !== undefined) payload.max_price = q.maxPrice;
  return payload;
}

export function hasStorableAlertPayload(q: TutorFilters & { day?: string }): boolean {
  return Object.keys(browseQueryToAlertPayload(q)).length > 0;
}

// When every match is a demo profile, say so. Do not talk as if someone can be booked.
export function newTutorAlertCopy(input: { bookable: number; demos: number; pro: string }): string {
  if (input.bookable === 0 && input.demos > 0) {
    return `כרגע רק פרופילים לדוגמה. לעדכן כשמצטרף ${input.pro} שאפשר לקבוע אצלו?`;
  }
  return `לעדכן כשמצטרף ${input.pro} שמתאים לחיפוש?`;
}

const MODE_LABELS: Record<TeachingMode, string> = {
  online: 'אונליין בלבד',
  in_person: 'אצלי בלבד',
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
  const units = (alert.bagrut_units ?? []).map(bagrutUnitFilterChipLabel).filter((l): l is string => !!l);
  if (units.length) parts.push(pickSummary(units));
  if (alert.gender) parts.push(`מגדר: ${GENDER_LABELS[alert.gender]}`);
  if (alert.locality != null) {
    parts.push(localityName ? `ב${bidiPlaceName(localityName)}` : 'ביישוב שנבחר');
  }
  const modes = alertModes(alert);
  if (modes?.length === 1) parts.push(MODE_LABELS[modes[0]]);
  else if (modes && modes.length > 1) parts.push(teachingModesSummary(modes, alert.domain ?? undefined));
  const price = priceSummary(alert.max_price);
  if (price) parts.push(price);
  return parts.length ? parts.join(' · ') : 'סינון שמור';
}

export const ALERT_LIMIT_MESSAGE = 'אפשר לשמור עד חמש התראות.';
export const ALERT_SAVED_MESSAGE = 'התראה נשמרה. נשלח מייל על כל פרופיל בעל מקצוע חדש שמתאים.';
export const ALERT_ERROR_MESSAGE = 'לא ניתן לשמור את ההתראה. נסו שוב.';
