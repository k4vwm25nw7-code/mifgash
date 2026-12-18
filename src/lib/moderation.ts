// Pure rules for reporting and blocking. Import-free so node --test can load it.
// Blocking is enforced in the app and, once migration 0070 is applied, in
// create_booking for a student booking or reschedule. A block check that fails
// to load counts as a block for contact ('unknown'), never as 'none'.

export const REPORT_TARGET_TYPES = ['tutor', 'review', 'booking'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_REASONS = [
  { id: 'inappropriate', label: 'תוכן לא הולם' },
  { id: 'spam', label: 'ספאם' },
  { id: 'harassment', label: 'הטרדה' },
  { id: 'misleading', label: 'פרטים מטעים' },
  { id: 'other', label: 'אחר' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['id'];

export const REPORT_TARGET_LABELS: Record<ReportTargetType, string> = {
  tutor: 'פרופיל',
  review: 'ביקורת',
  booking: 'הודעה',
};

export const REPORT_DETAILS_MAX = 1000;

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  inappropriate: 'תוכן לא הולם',
  spam: 'ספאם',
  harassment: 'הטרדה',
  misleading: 'פרטים מטעים',
  other: 'אחר',
};

/** none: no block. blocked: the caller blocked them. blocked_by: they blocked the caller. */
export type BlockRelation = 'none' | 'blocked' | 'blocked_by' | 'both';
/** A relation, or 'unknown' when the check failed to load. */
export type BlockCheck = BlockRelation | 'unknown';

/** The loaded relation, or 'unknown' when the check failed. */
export function settleBlockCheck(check: Promise<BlockRelation>): Promise<BlockCheck> {
  return check.then(
    (relation) => relation,
    () => 'unknown' as const,
  );
}

export function isReportReason(value: string): value is ReportReason {
  return REPORT_REASONS.some((reason) => reason.id === value);
}

export function isReportTargetType(value: string): value is ReportTargetType {
  return (REPORT_TARGET_TYPES as readonly string[]).includes(value);
}

export function reportReasonLabel(reason: string): string {
  return isReportReason(reason) ? REPORT_REASON_LABELS[reason] : 'אחר';
}

export function reportTargetLabel(targetType: string): string {
  return isReportTargetType(targetType) ? REPORT_TARGET_LABELS[targetType] : 'תוכן';
}

/** Optional details. Null when the text can be saved. */
export function validateReportDetails(details: string): string | null {
  if (details.trim().length > REPORT_DETAILS_MAX) {
    return `הפירוט ארוך מדי (עד ${REPORT_DETAILS_MAX} תווים)`;
  }
  return null;
}

/** The caller hid this person from their own search, profile and lists. */
export function hidesFromLists(relation: BlockCheck): boolean {
  return relation === 'blocked' || relation === 'both';
}

/** Either direction, or an unknown relation: no booking and no contact. */
export function forbidsContact(relation: BlockCheck): boolean {
  return relation !== 'none';
}

export function excludeBlocked<T extends { id: string }>(rows: readonly T[], blockedIds: ReadonlySet<string>): T[] {
  if (blockedIds.size === 0) return rows as T[];
  return rows.filter((row) => !blockedIds.has(row.id));
}

export function forbidsContactWith(
  userId: string,
  blockedIds: ReadonlySet<string>,
  blockedByIds: ReadonlySet<string>,
): boolean {
  return blockedIds.has(userId) || blockedByIds.has(userId);
}

export function mapBlockError(message: string): string {
  if (/no user/.test(message)) return 'אי אפשר לחסום: אין חשבון משויך לתוכן הזה.';
  if (/cannot block self/.test(message)) return 'אי אפשר לחסום את החשבון שלך.';
  if (/not allowed/.test(message)) return 'אין הרשאה לחסום כאן.';
  if (/not authenticated|not signed in/.test(message)) return 'יש להתחבר כדי לחסום.';
  return 'החסימה נכשלה. נסו שוב.';
}

/** One own block from my_blocks(). blocked_id is set only for a tutor the caller can see. */
export type BlockRow = {
  id: string;
  blocked_id: string | null;
  label: string;
  created_at: string;
};

export function blockedUserIds(rows: readonly BlockRow[]): string[] {
  return rows.flatMap((row) => (row.blocked_id ? [row.blocked_id] : []));
}

/** The server refused a booking because of a block; null for any other error. */
export function blockedBookingMessage(message: string): string | null {
  return /blocked user/.test(message) ? CONTACT_FORBIDDEN_MESSAGE : null;
}

export const REPORT_LIMIT_MESSAGE = 'שלחת הרבה דיווחים. נסו שוב מאוחר יותר.';
export const REPORT_DUPLICATE_MESSAGE = 'כבר דיווחת על התוכן הזה. נטפל בו בהקדם.';

/** content_reports limits (migration 0070) -> Hebrew copy. */
export function mapReportError(message: string): string {
  if (/too many reports/.test(message)) return REPORT_LIMIT_MESSAGE;
  if (/already reported/.test(message)) return REPORT_DUPLICATE_MESSAGE;
  return REPORT_FAILED_MESSAGE;
}

export const REPORT_SENT_MESSAGE = 'הדיווח נשלח. נטפל בו בהקדם.';
export const REPORT_FAILED_MESSAGE = 'שליחת הדיווח נכשלה. נסו שוב.';
export const CONTACT_FORBIDDEN_MESSAGE = 'אי אפשר לקבוע מפגש או ליצור קשר עם המשתמש הזה.';
export const BLOCKED_PROFILE_TITLE = 'המשתמש חסום';
export const BLOCK_CHECK_FAILED_MESSAGE = 'לא הצלחנו לטעון את פרטי הקשר וההזמנה.';
export const BLOCK_BUTTON_LABEL = 'חסימה';
export const BLOCKED_BUTTON_LABEL = 'נחסם';
export const UNBLOCK_BUTTON_LABEL = 'ביטול חסימה';
export const BLOCKED_HINT =
  'המשתמש נחסם. אפשר לבטל את החסימה בלחיצה נוספת על הכפתור או בפרופיל.';
export const UNBLOCK_FAILED_MESSAGE = 'לא ניתן לבטל את החסימה. נסו שוב.';
