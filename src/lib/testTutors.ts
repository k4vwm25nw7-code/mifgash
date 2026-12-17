// Lane test logins. Import-free so node --test can load it. The SQL copy is
// is_lane_test_email in migration 0077; the unit test keeps the two patterns
// identical. Who may read is_test tutors is decided in RLS (migration 0078).

// Every throwaway login this repo creates: test-<prefix>-<uuid>@example.com.
// Broader than the 0030 cron pattern, which only lists e2e|student|tutor|admin.
export const LANE_TEST_EMAIL = /^test-[a-z0-9]+-[0-9a-f-]{36}@example\.com$/;

export function isLaneTestEmail(email: string | null | undefined): boolean {
  return LANE_TEST_EMAIL.test((email ?? '').trim().toLowerCase());
}
