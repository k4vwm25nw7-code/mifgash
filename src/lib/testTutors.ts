// Who may see is_test tutor profiles. Import-free so node --test can load it.
// The SQL copy is is_lane_test_email in migration 0076; the unit test keeps
// the two patterns identical.

// Every throwaway login this repo creates: test-<prefix>-<uuid>@example.com.
// Broader than the 0030 cron pattern, which only lists e2e|student|tutor|admin.
export const LANE_TEST_EMAIL = /^test-[a-z0-9]+-[0-9a-f-]{36}@example\.com$/;

// Migration 0036: these logins may read is_test tutors off localhost.
export const THROWAWAY_VIEWER_EMAIL = /^test-(e2e|student|tutor|admin)-[0-9a-f-]{36}@example\.com$/;

// Same shape as public.test_tutors_visible().
const LOCALHOST_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:[0-9]+)?$/;

export function isLaneTestEmail(email: string | null | undefined): boolean {
  return LANE_TEST_EMAIL.test((email ?? '').trim().toLowerCase());
}

// Real accounts on the live site and in the native app must not be shown
// is_test profiles. A localhost page (the e2e run) and a 0036 throwaway login
// still see them.
export function hideTestTutorsFromViewer(viewer: {
  origin: string | null | undefined;
  email: string | null | undefined;
}): boolean {
  if (LOCALHOST_ORIGIN.test(viewer.origin ?? '')) return false;
  if (THROWAWAY_VIEWER_EMAIL.test((viewer.email ?? '').trim().toLowerCase())) return false;
  return true;
}
