Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: Gilad approved (Dec 18, 2026) replacing the app opening animation with a video he generated and approved. The prepared file is already committed at `assets/brand/intro/intro-portrait.mp4`: portrait 1080x1920, about 2.2 seconds, about 190KB, H.264, no audio. It is the Higgsfield handshake clip sped up to about 2.2s and centered on a matching purple background. Do not re-encode, crop, recolor, or replace this file.

Goal: on cold start, play this video as the intro instead of the current coded `IntroAnimation` (logo fade + sparks). It must display in portrait, filling the phone screen, not as a landscape strip. On a wide web window, keep the portrait video centered and fill the rest with the same purple (#34116B), without stretching or cropping the hands.

Keep existing intro behavior:
- plays once per cold start
- a tap skips it
- reduced motion skips it
- when it ends, it reveals the app the same way as today
- if the video cannot play, fall back to the current intro or the static logo, and do not block startup

A video player dependency is allowed only if needed (prefer `expo-video`, the Expo SDK player). Use it on web too if that is simpler, otherwise a plain video element on web. Muted, plays inline, no controls.

Update intro tests that assert the old animation so they cover the video intro: plays once, skip, reduced motion, and the fallback. Remove the old animation only if nothing still uses it; keep the fallback if it is the fallback.

Verify: npx tsc --noEmit, npx expo lint, npm test, intro e2e spec, and pr-checks.yml. Look at the intro on a phone-sized viewport (about 390x844) and confirm it is portrait and the hands are fully visible. Squash-merge if green, confirm Cloudflare Pages deploy succeeds.

Report: what changed, PR URL, merged yes/no, whether a dependency was added, test results, deploy status.


---
## Result (2026-12-18 15:03, lane, claude, attempt 1)
Status: success, engine: claude, turns: 51, cost: $1.8532232, 14 min

 with `#34116B` purple on both sides.
- **Kept behaviour:** it plays once per cold start, a tap skips it, reduced motion skips it, and when it ends it fades into the app as before.
- **Fallback:** the old coded animation is kept as the fallback. It plays if the video errors, can't autoplay (for example iOS low-power mode), or shows no frame within 2.5 s. A video that never ends is cut off at 4 s, so startup is never blocked.
- **Web vs phone:** web uses a plain `<video>` element (`src/components/IntroVideo.tsx`); iOS and Android use `expo-video` (`src/components/IntroVideo.native.tsx`). The rest of the intro is in `src/components/Intro.tsx`, which replaces `IntroAnimation.tsx`.

**Dependency added: yes, `expo-video`** (`~58.0.14`, the Expo SDK player). React Native has no built-in video player, so the phone apps need it; its plugin entry is in `app.json`. The iOS and Android apps will only show the video after a new native build. Web has it now.

**One visible seam on wide windows:** the clip's own background is a slightly different purple from `#34116B`, so you can see where the video ends and the side fill begins. On a phone the bands are only above and below the video, so it's less noticeable. I used `#34116B` as the brief asked and didn't touch the file; matching the side fill to the clip's purple instead would be a one-line change if Gilad prefers it.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/268. **Merged: yes** (squash). It has no migration and no changes to RLS, auth or permissions.

**Tests**
- Typecheck and lint are clean, and `npm test` passed 740/740.
- The intro e2e spec (`tests/e2e/intro.spec.mjs`) passed 5/5 in Chrome. It covers: play with portrait size checks, tap to skip, replay on reload, playing to the end, the wide window, reduced motion, and the fallback when the video is blocked. The browse, category-tiles and hero specs passed too, 18/18 in all.
- expo-doctor passed 20/20. iOS and Android prebuild and bundle export worked, and the video is in both bundles. The secret scan was clean.
- `pr-checks.yml` passed on the branch. Main hadn't moved, so no rebase was needed.
- I didn't run the intro spec in WebKit, and the full e2e suite wasn't run.

**Deploy:** the "Deploy to Cloudflare Pages" run on main succeeded. On the live site the video plays at 1080x1920 and the intro closes by itself. Public search shows exactly the 13 demo tutors plus "בדיקה בדיקה" (502eec57…). The test-user cleanup deleted 0 users.

**Open:** nothing.
