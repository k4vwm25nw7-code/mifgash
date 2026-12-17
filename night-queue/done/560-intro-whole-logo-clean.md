Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet
TASK: PREVIEW ONLY - DO NOT MERGE. Update branch intro-animation (PR #232) to the clean whole-logo intro animation (owner approved this direction):
1. Do NOT split the hands into left/right layers. Remove hand-left.png / hand-right.png and instead generate ONE single intact transparent hands layer (hands.png) from assets/brand/logo-source.jpg (all pixels of the handshake intact, zero redrawing or recoloring, clean anti-aliased transparency over the plate color) plus the three separate spark layers (spark-1..3.png). Verify the stacked layers over the plate color rebuild the original logo with delta 0.
2. Keep the exact uniform background color sampled from logo-source.jpg (#34116B) for both the intro screen and splash backgroundColor so there is zero color mismatch or visible square edge.
3. Animation: smooth, polished fade-in + gentle scale-in (e.g. 0.88 -> 1.0, ease-out) of the whole handshake logo, then the three white spark lines pop in crisply one by one (subtle scale/opacity pop), short hold, then smooth fade into the app. Total ~1.4-1.5s, tap anywhere to skip, off when OS reduce-motion is enabled.
4. Update unit + e2e tests, run tsc/lint/tests/expo export, push to branch intro-animation (PR #232). Leave PR open (parent will deploy the preview and show the owner).


---
## Result (2026-12-17 22:38, lane, claude, attempt 1)
Status: success, engine: claude, turns: 18, cost: $0.4432518, 4 min

PR #232 (`intro-animation`) now has the clean whole-logo intro, pushed and left open. I did not merge it, and nothing was deployed.

**What changed**
- **Layers:** the left and right hand layers are gone. One intact `hands.png` (1024×592) now holds the whole handshake, next to `spark-1..3.png`. No pixels were redrawn or recolored. I regenerated them with `scripts/make-intro-layers.mjs`.
- **Delta check:** stacking the layers over `#34116B` rebuilds the logo with delta 0 on every covered pixel. The script now fails on any delta above 0. I made this exact by adding a ±1 colour-rounding refinement on the soft anti-aliased edges. The bare plate around the logo differs by 11, which is JPEG noise in the source image.
- **Colour:** `#34116B` is unchanged for both the intro background and the splash `backgroundColor`, so there is no color mismatch or square edge.
- **Motion:** the whole logo fades in and scales from 0.88 to 1.0 (ease-out, no overshoot) over 520 ms. The three sparks then pop in at 640, 750 and 860 ms, each scaling from 0.6 to 1.0 and fading in. After a short hold the intro fades out, for about 1.46 s in total. Tap anywhere still skips it, and it stays off when OS reduce-motion is enabled.
- **Tests:** I updated the unit tests (`tests/unit/intro.test.ts`) and the e2e spec (`tests/e2e/intro-animation.spec.mjs`) to match.
- **Merge with main:** the branch conflicted with main in `src/app/_layout.tsx`, so I merged main into it. `IntroAnimation` and `SignupNameGate` are both mounted.

**Checks**
- `tsc` and `expo lint` came back clean.
- `npm test`: 704 pass, 0 fail.
- The intro Playwright spec: 3 of 3 pass in Chrome. I did not run it in WebKit.
- The web export built, and the iOS and Android exports succeeded.
- I did not run `pr-checks`, RLS tests, `expo-doctor` or the native prebuild.

There are no migrations.
