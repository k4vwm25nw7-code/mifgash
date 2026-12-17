Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet
TASK: Two small UI polish fixes (owner approved both):
1. Home screen "בעל מקצוע? הצטרפו" entry point: remove the floating bare text link above the search results list. Instead, place a compact translucent white pill button on the LEFT side of the purple top header bar (opposite the "Leenk" wordmark + icon on the right, aligned vertically with them): subtle semi-transparent white background (e.g. rgba(255,255,255,0.16)), white text ("הצטרפות כבעל מקצוע" or "בעלי מקצוע?" - keep it short so it fits cleanly on 375px iPhone width without wrapping or colliding with the Leenk logo), rounded pill, tapping opens the pro join flow. Also tighten the excessive vertical whitespace around the "סינון" control above the results count ("נמצאו X בעלי מקצוע") so the top of the results list sits cleanly with balanced spacing.
2. Phone sign-in / sign-up card (Profile screen and any other phone-auth card): remove the small explanatory subtitle line under the card heading ("כניסה עם מספר טלפון" / "נרשמים עם מספר טלפון"), i.e. "נשלח קוד התחברות ב-SMS לנייד. אין צורך בסיסמה." (and any identical SMS explanation subtitle under phone sign-up headings). Keep the screen clean; don't break tests that assert on the removed copy (update those tests to match).
Keep all shared components/theme rules (must pass the UI consistency check added in PR #238). Run lint/typecheck/tests, pass pr-checks.yml, merge, confirm the Pages deploy succeeds.


---
## Result (2026-12-17 21:01, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 13 min

I'll start by locating the home header, the "בעל מקצוע" link, and the phone sign-in subtitle so both polish changes stay consistent with the existing UI.The join link sits above the results, and the phone card still has the SMS subtitle. I'll move a short pill into the header and drop that line.The header specs passed. The profile tab test still looks for an email field, so I’ll align it with the phone form and check the home layout.The home join entry is now a short pill in the header, and the phone sign-in card no longer repeats the SMS explanation.

**What changed**
- Removed the floating "בעל מקצוע? הצטרפו" link above the results. A translucent white pill, "בעלי מקצוע?", sits on the left of the purple header, opposite the Leenk wordmark, and opens `/become-pro`. Tutors do not see it. It stays on one line at 375px, including after the header collapses. Spacing around "סינון" and the results count is tighter.
- Removed the subtitle "נשלח קוד התחברות ב-SMS לנייד. אין צורך בסיסמה." under "כניסה עם מספר טלפון".

**Ship**
- PR: https://github.com/k4vwm25nw7-code/mifgash/pull/242
- Merged: yes (squash). No migration. `pr-checks.yml` on the branch passed (run 50132110024).
- Deploy to Cloudflare Pages on main: success (run 50132439191). The live page includes "בעלי מקצוע?" and not the old link or SMS subtitle.
- Public search: 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) and nothing else.
- `cleanup:test-users`: deleted 0.

**Tests**
- `tsc`, lint, and unit tests: 695 passed, 0 failed.
- Playwright (`--workers=1`, `E2E_PORT=8081`): hero header at 375/430/1280, phone login, and tabs — 12 passed after the signed-out profile spec was updated from the old email field to "נייד".The home header pill and the shorter phone sign-in card are on main.

https://github.com/k4vwm25nw7-code/mifgash/pull/242 was squash-merged. `pr-checks` passed, and the Cloudflare Pages deploy succeeded. Live search still shows the 13 demo tutors plus "בדיקה בדיקה" and nothing else.
