Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: Overnight end-to-end scan of the flows Comen promises, after today's changes. Gilad approved this on Dec 18, 2026.

Today's changes to cover, plus the surrounding promised flows:
- Profile order: account, updates (Google Calendar, WhatsApp, email), alerts, join as a professional, logout/delete.
- Profile alerts: "התחברת עם" is gone; the WhatsApp pill spacing; the "צור" button left of "ההתראות שלי" opens the same filter sheet used to create an alert from search; the empty-state sentence now says an alert can be created here with "צור" or from professional search.
- Professional signup: more than one category, and bagrut unit choices placed between subjects and levels, collapsible package fields.
- Student side: "הוספה ליומן" buttons were removed. The only calendar path is automatic Google Calendar sync from the profile, and a lesson reaches both calendars only after the professional approves it, including automatic approval.
- In-app notices are only a compact fallback on the profile, when there is no WhatsApp and no email.
- Also walk the promised flows end to end: phone sign-in, search and filters, booking request, professional approve/decline/reschedule/cancel, alerts, weekly summary, admin approval of a new professional (including the admin email), account deletion, privacy/terms/contact.

Rules:
- Reproduce each bug and state the root cause with file:line before changing code.
- Fix only clear bugs. Do not add features, do not change copy or design that Gilad chose, and do not put explanations under titles.
- Anything that needs a product decision: do not change it. List it in the report.
- Do not change public URLs and do not touch PR #300. Do not redirect mifgash-il. Do not resubmit WhatsApp templates.
- Write the findings to docs/e2e-scan-2026-12-18.md: what was checked, what passed, what was fixed (with PR), and what is left for Gilad to decide.
- Small fix PRs may be squash-merged when pr-checks.yml passes and the merge rule allows it. Risky changes stay open.


---
## Result (2026-12-18 22:15, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 24 min

rt sheet no longer spins forever, and a sixth alert from the profile shows the five-alert limit. That is on main as [PR #316](https://github.com/k4vwm25nw7-code/mifgash/pull/316). Findings are in `docs/e2e-scan-2026-12-18.md`.

**Merged:** yes. No migration. `pr-checks.yml` on the branch passed (typecheck, lint, 765 unit tests, web build). Deploy to Cloudflare Pages on main succeeded (both `comen-il` and `mifgash-il`).

**What was wrong**
- "צור" on the profile opened the search filter sheet with no result count. The sheet treats a missing count as "still loading", so "הצגת תוצאות" spun and never finished (`FilterSheet.tsx` counting flag, `profile.tsx` passed `count={null}`).
- Saving a sixth alert from the profile showed the generic failure. Search already maps the server limit to "אפשר לשמור עד חמש התראות."

**Checked and passed:** profile order (account, updates, alerts, join, logout/delete), "התחברת עם" gone from the profile, WhatsApp pill spacing, the "צור" sheet and empty-state sentence, multi-category signup, bagrut units between subjects and levels in the wizard, collapsible package fields, no student "הוספה ליומן", Google Calendar only after approval (including automatic approval), in-app notices only as the no-WhatsApp/no-email fallback, plus phone sign-in, search, booking approve/cancel, weekly summary, admin reject, account deletion, privacy, terms and contact. Playwright: 53 passed, then the phone-login email spec failed on a locator and passed after the fix. Live public search shows the 13 demo tutors and "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) only. `cleanup:test-users` deleted 0 users.

**Left for Gilad**
- The tutor dashboard still has "הוספה ליומן". Student screens do not.
- Profile editing still puts bagrut units under the levels. The join wizard puts them between subjects and levels.
- Saved alerts drop gender, bagrut units and "פנוי השבוע".
- The anonymous review name is still "תלמיד/ה".
- Store listing copy still mentions "הוספה ליומן".

Public URLs, PR #300, the mifgash-il redirect and WhatsApp templates were not changed.The scan is on main in [PR #316](https://github.com/k4vwm25nw7-code/mifgash/pull/316). The profile alert sheet no longer spins forever, and a sixth alert shows the five-alert limit.

`pr-checks` passed and the Cloudflare deploy on main succeeded. Live search shows the 13 demo tutors and "בדיקה בדיקה" only. The earlier Playwright failure was the phone-login email locator; that spec passed after the fix.
