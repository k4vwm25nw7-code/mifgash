Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude

TASK: Think through animations, micro-interactions and automations that would make the app feel modern and sophisticated: screen transitions, skeleton loaders, haptics (expo-haptics is installed), a booking success moment, pull-to-refresh polish, list item enter animations, smart defaults (suggest the next free slot, remember last filters), and which automations already exist (reminders etc.). Use what is already installed (react-native-reanimated, expo-haptics, expo-router); no new dependencies unless clearly justified in the doc. Deliver docs/ux-motion-proposals.md with prioritized options (impact, effort, risk, respects reduced-motion). Implement the top 3-5 on one branch with an open PR and DO NOT MERGE (Gilad chooses visual options first). If the Cloudflare Pages setup supports branch previews, deploy a preview for the branch (npx wrangler pages deploy dist --project-name mifgash-il --branch <branch> after npm run build:web; CLOUDFLARE secrets may not be in this job, in that case say so) and put the preview URL and PR URL in the report.


---
## Result (2026-12-17 07:18, lane, claude, attempt 1)
Status: success, engine: claude, turns: 73, cost: $3.6450469999999986, 25 min

mifgash/pull/199 (body includes "Brief: 120-ux-motion-proposals")

**What changed**
- **`docs/ux-motion-proposals.md`**:
  - **What already exists:** the app has more than expected. There are motion settings that respect the system's reduce-motion setting, list items that fade in, skeleton loaders, the booking success animation, press haptics, bottom sheets, a scroll-linked search header, and pull-to-refresh on search. The doc also lists the automations already running: push and email reminders, auto-decline of stale requests, tutor alerts and the various notice emails.
  - **15 prioritised options**, each rated for impact, effort, risk and reduced-motion support, plus "not recommended" and "decisions needed" sections. No new dependencies.
- **Implemented on the branch:**
  1. **Nearest free slot:** a card at the top of the slot picker ("המועד הפנוי הקרוב · היום · 08:15"). One tap picks it, both when booking and when rescheduling.
  2. **Search remembers the last filters** on the device: category, subjects, levels, modes, price, "פנוי השבוע" and gender. A `?c=` or `?mode=` link takes priority, stored values are checked against the app's lists, and "ניקוי" clears them.
  3. **Pull to refresh** on "השיעורים שלי" and the tutor dashboard, on iOS and Android only.
  4. **Success and error haptics** for booking, moving and cancelling a lesson, also native only.

**Merged:** no. The brief says you choose the visual options first.

**Migration:** none, and no changes to RLS, auth or permissions.

**Tests**
- tsc and lint are clean, and `npm test` passed 613/613, including new unit tests.
- The relevant Playwright specs passed, including a new test that filters survive a reload and that a `?c=` link wins, and a check for the new slot card. The full e2e suite was not run.
- pr-checks.yml on the rebased branch passed.
- expo-doctor passed 20/20, iOS and Android prebuild and export are OK, and the secret checks are clean.
- RLS tests were not run because there is no migration.

**Deploy / preview:** none. This job has no Cloudflare credentials, so I couldn't deploy a branch preview. I also didn't trigger `deploy.yml`, because it always deploys to `main`, which is production.

**Open**
- One existing test fails intermittently: `booking.spec.mjs` test d's period-header `aria-expanded` check. It also failed on an unmodified main build at 05:07 UTC, after passing on main a few minutes earlier, so this branch didn't cause it.
- `npm run cleanup:test-users` deleted 0 users.
