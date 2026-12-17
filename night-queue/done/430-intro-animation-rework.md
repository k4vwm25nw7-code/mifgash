Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: PREVIEW ONLY - DO NOT MERGE. Rework the intro animation on the existing branch intro-animation (PR #232). Owner feedback: the current version does not look like a handshake - it looks messy and strange. New approach: the handshake must ALWAYS appear whole and intact exactly as in assets/brand/logo-source.jpg - do NOT cut, split or move the hands apart. Animate the complete logo only: fade + gentle scale-in (e.g. 0.85 to 1) of the full handshake, then the three white spark lines pop in one by one (they are separate strokes above the hands; isolating them is fine as long as the hands layer stays pixel-identical to the logo), short hold, then fade into the app. Max about 1.5s total, tap to skip, respects reduce motion. Remove any leftover hand-split layers/assets. Push to the same branch; the parent will deploy the preview. Report what changed.


---
## Result (2026-12-17 17:27, lane, claude, attempt 1)
Status: success, engine: claude, turns: 49, cost: $1.7748545999999998, 9 min

reworked the intro animation and pushed it to `intro-animation` for the preview. It is not merged, as the brief asked.

**What changed**
- **The handshake is never cut or moved apart now.** The whole logo fades in and grows from 0.85 to full size (440 ms). Then the three white spark lines pop in one at a time, left to right (at 360, 480 and 600 ms). After a short hold of about 0.45 s, it fades into the app. Total time is 1.44 s. Tap to skip and the reduce-motion setting still work, and it still plays once per cold start.
- **Images, taken straight from the logo with nothing redrawn:**
  - `hands.png` is the full logo with only the three sparks taken out. Every pixel inside the hands, outlines included, is the logo's own pixel. Only the purple background around the hands is transparent; those background pixels are within a few shades of the screen's purple, so the edges are seamless.
  - Each spark has its own small image, placed at its exact spot in the logo.
  - The old left-hand, right-hand and sparks images are deleted.
- **Generator script:** `scripts/make-intro-layers.mjs` stops with an error if stacking the new images on the purple background doesn't reproduce every hand and spark pixel of the logo exactly. It currently matches with no difference. It also checks the spark positions against the ones the app uses.
- **Web sizing fix:** on web the images rendered at their file size, which blew up the hands and sparks. They are now sized explicitly. I captured frames of the running build, and the frame at 0.95 s matches the logo.
- **Rebase:** I rebased the branch on current main. The old test waited for a home-screen heading ("קל לקבוע") that no longer exists, so it now waits for the home screen's top section instead.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/232. I updated the description and added "Brief: 430-intro-animation-rework".

**Results**
- Merged: no; this is preview only.
- Migration: none.
- Typecheck and lint pass, unit tests pass 687/687, and the intro end-to-end tests pass 3/3 in Chrome.
- Not run: the pr-checks workflow, the WebKit tests, the RLS tests, the native builds, and a deploy. The parent is handling the preview deploy.

**Open**
- The branch was rebased, so I had to force-push it (the safe form that refuses if someone else pushed in between). That rewrote the earlier preview's commits on that branch.
- The sparks pop left to right. Right to left, or the middle one first, is a one-line change if the owner prefers.
