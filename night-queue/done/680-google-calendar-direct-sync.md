Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: opus
AFTER: 640-weekly-digest-past-and-upcoming
TASK: Build direct Google Calendar OAuth sync for pros ("בעלי מקצוע"):
When a pro connects their Google Calendar once from their Profile screen, every booking they confirm is automatically created in their Google Calendar right away, and any confirmed booking that is canceled is automatically deleted from their Google Calendar (and rescheduled/updated if applicable).
Implementation requirements:
1. Purely additive Supabase migration (next free number in supabase/migrations):
   - Table tutor_google_calendar_tokens (tutor_id PK referencing tutors, refresh_token, access_token, access_token_expires_at, calendar_id default 'primary', google_email, connected_at, updated_at) with strict RLS: only service_role can read/write tokens (no client access to tokens!); expose safe connection status (connected boolean, google_email, connected_at) via an authenticated RPC or view/column readable only by the tutor themselves.
   - Nullable column bookings.google_calendar_event_id text (to track the created event for updates/deletion).
2. Supabase Edge Functions:
   - google-calendar-auth: authenticated POST to generate a signed state + Google OAuth consent URL (scope https://www.googleapis.com/auth/calendar.events + userinfo.email, access_type=offline, prompt=consent); GET callback that exchanges code for tokens, stores them in tutor_google_calendar_tokens, and redirects cleanly back to the app profile with ?gcal=connected (or ?gcal=error); authenticated DELETE/POST action to disconnect (revoke token best-effort + delete row).
   - google-calendar-sync (helper module + edge function invoked on booking confirm / cancel / reschedule): loads tutor's tokens, refreshes access_token if expired, creates Google Calendar event on booking confirm (title with subject/client name, Asia/Jerusalem start/end times, location/mode note, Leenk booking link), saves google_calendar_event_id on booking; deletes the Google Calendar event when booking is canceled (ignoring 404/410 cleanly) and clears google_calendar_event_id. Failures must be non-blocking to booking confirm/cancel (never break booking confirmation if Google API fails or tutor isn't connected; log cleanly).
   - Gracefully handle missing GOOGLE_CALENDAR_CLIENT_ID / GOOGLE_CALENDAR_CLIENT_SECRET env vars (return clean 503 "not configured" JSON so app UI shows a clear "בקרוב / ממתין להגדרה" or graceful message without crashing).
3. App UI in src/app/(tabs)/profile.tsx (for pros only):
   - Add a clean "יומן גוגל" card matching existing profile cards: when disconnected, shows a short explanation ("כל שיעור שתאשר יתווסף אוטומטית ליומן גוגל שלך, וביטול יסיר אותו.") and a "חיבור ליומן גוגל" button; when connected, shows the connected Google email, green "מחובר" badge, and a "ניתוק יומן" button with confirmation.
   - Handle ?gcal=connected / ?gcal=error return query params with a clean feedback banner.
4. Wire booking confirm and booking cancel flows (in src/lib/api.ts or server-side trigger/RPC/edge call) so confirming a booking triggers sync-create and canceling triggers sync-delete automatically when the tutor has Google Calendar connected.
5. Document the exact Google Cloud Console setup steps (authorized redirect URI, scopes, required Supabase secrets GOOGLE_CALENDAR_CLIENT_ID, GOOGLE_CALENDAR_CLIENT_SECRET, GOOGLE_CALENDAR_STATE_SECRET) in docs/google-calendar-setup.md (no secrets in repo!).
6. Write thorough unit tests (OAuth state verification, event payload builder in Asia/Jerusalem, token refresh logic, confirm/cancel sync behavior including 404/410 idempotency and non-blocking error handling, UI card states). Pass tsc, lint, unit tests, relevant e2e specs, and pr-checks.yml. Squash-merge to main if purely additive, apply migration, deploy edge functions if Supabase CLI auth is available (note clearly in report), and confirm Cloudflare Pages deploy succeeds.


---
## Result (2026-12-18 02:28, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 26 min

I'll start from the phase 2 spec and the current profile, booking, and Edge Function patterns so the Google Calendar sync stays additive and matches the app.The proposal’s phase 2 is about filters and packages, not calendar sync. I’ll follow the brief and match the existing profile, booking, and Edge Function patterns.The sync will be additive: tokens stay server-only, booking confirm and cancel stay non-blocking, and the profile card is the only new UI. I'll add the migration, the pure calendar logic, and the two Edge Functions next.Pros can connect Google Calendar from their profile. Confirming a lesson creates the event, cancelling removes it, and moving a lesson replaces it. The booking still succeeds when Google is unavailable or the pro is not connected. Refresh tokens are stored for the server only.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/259  
**Merged:** yes (squash). The migration only adds tables, a nullable column, and a status function.  
**Migration:** yes. `0082_google_calendar` is recorded. A second `db:apply` applied nothing.  
**Edge functions:** deployed (`google-calendar-auth` with JWT verification off, `google-calendar-sync` with it on).

**Tests**
- `tsc`, lint, and `npm test`: pass (746 unit tests).
- Playwright (`--workers=1`, `E2E_PORT=8081`): 5 passed (`google-calendar` and `weekly-digest`).
- RLS: 1 passed after the migration was applied.
- `pr-checks.yml` on the branch: pass. Deploy to Cloudflare Pages on main: pass (run 50192325507).

Public search shows 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) and nothing else. `cleanup:test-users` deleted 0 users.

**Still open:** the three Google secrets are not set, so connect currently returns to the profile with "חיבור היומן עדיין לא הוגדר". The operator steps are in `docs/google-calendar-setup.md`. Disconnect does not delete events already on the calendar, and deleting an account does not call Google.
