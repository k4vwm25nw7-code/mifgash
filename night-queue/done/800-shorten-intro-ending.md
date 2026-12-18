Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: Gilad approved (Dec 18, 2026) a slightly shorter opening intro. Two changes only:

1. Replace the intro video `assets/brand/intro/intro-portrait.mp4` with the approved shorter clip already committed at `assets/brand/intro/intro-portrait-short.mp4` (portrait 1080x1920, about 1.67 s, no audio). It is the current portrait handshake clip with the hold after the three spark lines trimmed. Do not re-encode, crop, or recolor it. Point the intro at this file on web and native. Remove the old clip only if nothing still uses it.
2. Shorten the final fade from the intro into the app from 420 ms to 300 ms (`exitMs` in `src/lib/intro.ts`, currently 420). Do not change the tap-skip fade (`skipMs`) or the fallback logo motion timings except where a test or duration constant must follow the new video length.

Keep: plays once per cold start, tap skips, reduced motion skips, fallback to the coded logo motion if the video cannot play.

Update tests that assert the old video length or the 420 ms exit fade. Verify npx tsc --noEmit, npx expo lint, npm test, intro e2e specs, and pr-checks.yml. Squash-merge if green and confirm the Cloudflare Pages deploy succeeds. Confirm the live site serves the shorter video.

Report: what changed, PR URL, merged yes/no, test results, deploy status.


---
## Result (2026-12-18 15:18, lane, claude, attempt 1)
Status: success, engine: claude, turns: 18, cost: $0.6003346000000002, 7 min

The intro now plays the shorter approved clip, and the fade into the app is 300 ms instead of 420 ms. Both are merged and live.

**What changed**
- **Video:** web and native now play `assets/brand/intro/intro-portrait-short.mp4` exactly as committed, with no re-encode. Nothing else used the old `intro-portrait.mp4`, so I removed it.
- **Fade:** `exitMs` in `src/lib/intro.ts` went from 420 to 300. The tap-skip fade (140 ms) and the fallback logo motion timings are unchanged.
- **Tests:** the unit test now expects the fallback logo motion to last 2070 ms (it was 2190) and checks the video cutoff against the 1.67 s clip. The intro e2e test now also checks that the clip is 1.5–1.8 s long.
- The rest of the intro behaves as before: it plays once per cold start, a tap skips it, reduced motion skips it, and the logo motion plays if the video can't load. The e2e specs cover all four.

**Results**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/269
- **Merged:** yes, squash-merged. The branch was up to date with main and there is no migration.
- **Local tests:** `npx tsc --noEmit` and `npx expo lint` are clean, `npm test` passed 740 of 740, and the intro e2e spec passed 5 of 5 in Chrome. The iOS bundle export includes the new clip byte for byte; I did not run the Android export.
- **pr-checks.yml:** passed (run 50302593743).
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded (run 50302998535).
- **Live check:** https://mifgash-il.pages.dev now plays `intro-portrait-short.…mp4`, which is identical to the committed file and lasts 1.67 s.
- **Test users:** `cleanup:test-users` deleted 0 users, and nothing is still open.
