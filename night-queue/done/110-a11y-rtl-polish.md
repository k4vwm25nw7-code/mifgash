Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet

TASK: Accessibility and RTL pass over all screens: accessibilityLabel/role/hint for screen readers on interactive elements and icons, touch targets at least 44x44, text contrast (WCAG AA), dynamic font scaling without clipping, RTL alignment and icon direction, and empty/error/loading states on every list and form. Small focused changes, keep the design. Add tests where logic changes. Group into a few PRs by area.


---
## Result (2026-12-16 23:40, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 25 min

ext I’ll wire labels, 44px targets, and loading announcements through search, the tutor page, and the account screens.Accessibility and RTL polish is in three open pull requests, rebased on the latest `main`. They are not merged: GitHub Actions is failing every `pr-checks` run in a few seconds with no runner and no steps, including the queue supervisor on `main`.

**What changed**
- Shared controls: screen-reader names on chips, segments, links, fields, and loading placeholders. Button and tab labels can wrap as text scales. Skeletons are hidden from assistive tech and announced as busy. Decorative marks in empty and error states are hidden.
- Search and tutor: result cards and week days have accessible names. The week grid grows with the font size. Locality controls, home filter chips, and the alert button are at least 44px.
- Account and forms: single-choice chips (contact topic, ratings, weekdays, lesson length, family invite, payment marks, reports) are radio groups. Short account actions are at least 44px. Share and review outcomes are announced. End-to-end roles were updated to match.

**PRs**
- https://github.com/k4vwm25nw7-code/mifgash/pull/195
- https://github.com/k4vwm25nw7-code/mifgash/pull/196
- https://github.com/k4vwm25nw7-code/mifgash/pull/197

**Merged:** no. `pr-checks.yml` on each branch failed immediately (no runner). Same failure on other workflows, so this is not a test failure in these branches.

**Migration:** no.

**Tests:** `tsc` pass. `expo lint` pass (one existing warning in `index.tsx`). Unit tests 595 passed, 0 failed. Playwright 34 passed, 0 failed (`browse`, `contact`, `tabs`, `family`, `lessons`, `tutor-students`, `fitness`, `--workers=1`). No RLS run (no migration).

**Deploy:** not run.

**Open:** merge these three in order (195, then 196, then 197) once Actions can start a runner, then run the deploy workflow on `main`. `cleanup:test-users` deleted 0 users.The Playwright run finished cleanly. I'll check whether GitHub Actions is accepting jobs again so the three pull requests can be merged.Playwright finished successfully: **34 passed, 0 failed** across browse, contact, tabs, family, lessons, tutor students, and fitness.

The three pull requests are still open. GitHub Actions is still failing `pr-checks` immediately, with no runner, so they have not been merged.

- https://github.com/k4vwm25nw7-code/mifgash/pull/195
- https://github.com/k4vwm25nw7-code/mifgash/pull/196
- https://github.com/k4vwm25nw7-code/mifgash/pull/197
