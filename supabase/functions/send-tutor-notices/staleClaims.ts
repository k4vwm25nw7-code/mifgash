/** Minutes after which a claimed-but-unsent outbox row is reclaimed on cron start. */
export const STALE_CLAIM_MINUTES = 15;

export function staleClaimCutoffIso(nowMs: number): string {
  return new Date(nowMs - STALE_CLAIM_MINUTES * 60 * 1000).toISOString();
}

export type StaleClaimRow = {
  sent_at: string | null;
  claimed_at: string | null;
  attempts: number;
};

/** Rows matching this predicate are selected for stale reclaim (mirrors the cron query). */
export function isStaleClaimCandidate(
  row: StaleClaimRow,
  cutoffIso: string,
  maxAttempts: number,
): boolean {
  return (
    row.sent_at === null
    && row.claimed_at !== null
    && row.claimed_at < cutoffIso
    && row.attempts < maxAttempts
  );
}

export const STALE_OUTBOX_TABLES = [
  { table: 'tutor_cancel_emails', keys: ['booking_id', 'channel'] as const },
  { table: 'tutor_alert_emails', keys: ['alert_id', 'tutor_id', 'channel'] as const },
  { table: 'tutor_booking_emails', keys: ['booking_id', 'channel'] as const },
  { table: 'tutor_approval_emails', keys: ['tutor_id', 'channel'] as const },
  { table: 'tutor_rejection_emails', keys: ['tutor_id', 'channel'] as const },
  { table: 'admin_tutor_notice_emails', keys: ['tutor_id', 'channel'] as const },
  { table: 'family_booking_emails', keys: ['booking_id', 'kind', 'channel'] as const },
  { table: 'lesson_reminder_emails', keys: ['booking_id', 'channel'] as const },
  { table: 'tutor_pending_nudge_emails', keys: ['booking_id', 'channel'] as const },
  { table: 'tutor_weekly_digest_emails', keys: ['tutor_id', 'week_start', 'channel'] as const },
  { table: 'contact_messages', keys: ['id'] as const },
  { table: 'content_report_emails', keys: ['report_id', 'channel'] as const },
] as const;
