Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: PREVIEW ONLY - DO NOT MERGE. Rework the intro animation again on branch intro-animation (PR #232). Owner feedback:
1. He DOES want the hands to move and shake each other: left hand+arm slides in from the left, right hand+arm from the right, they meet and clasp exactly into the final logo pose, a small up-down shake, then the three sparks pop, short hold, fade into the app. Total about 1.5-2s, tap to skip, respects reduce motion.
2. The background must be one uniform color - today there is a visible mismatch between the logo image's purple and the intro screen's purple.
Previous attempt to split the hands looked messy and not like hands - avoid that. Requirements for the layers (scripts/make-intro-layers.mjs): build them only from assets/brand/logo-source.jpg pixels (no redrawing, no recoloring of the artwork). Remove the purple background to transparency with clean anti-aliased edges (no purple fringe). Segment carefully so each layer is one complete hand with its whole arm and sleeve; where the hands overlap at the clasp, assign every pixel to the hand that is in front so that at the final pose the composite is pixel-identical to the logo (verify with an automated diff of the final frame vs the logo, tolerance for anti-aliasing only). The intro screen background must be exactly the logo's own background color (sample it from the image) so there is no seam.
Verification: render key frames (start, mid-slide, clasp, end) to PNGs in a temp folder, look at them yourself, and iterate until each hand clearly reads as a hand at every frame. Do not commit the frame PNGs. Push to the same branch; the parent deploys the preview. Report what changed.


---
## Result (2026-12-17 18:34, lane, claude, attempt 1)
Status: success, engine: claude, turns: 70, cost: $3.9011810000000002, 20 min

 out without bouncing past, so the cut end of an arm never shows on screen.
- The clasp then shakes up and down a little, for 340 ms.
- The three sparks pop in one by one, there's a short hold, and the intro fades into the app.
- Tap skips it, and it doesn't play when the phone's reduce-motion setting is on.
- On a phone the hands span the full screen width, so the arms run to the screen edges.

**One background colour:** I sampled the logo's own purple (#34116B). The old intro used #33106A and the splash screen used #35136A, which caused the visible mismatch. The intro background and the splash colour in `app.json` now both use #34116B. The hand layers have no background of their own, so there's no visible square either. In screenshots of the real web build, every background pixel is #34116B.

**The layers (`scripts/make-intro-layers.mjs`):** they are built only from `logo-source.jpg` pixels, with nothing redrawn or recoloured.
- There are now two hand files, `hand-left.png` and `hand-right.png`, each a whole hand with its arm and sleeve, plus the three sparks. The old single `hands.png` is gone.
- The cut follows the logo's own dark outlines. The outlines go to the right hand, because it's in front. Apart, the right hand reads as an open hand with the thumb out, and the left as a hand with its fingers.
- The purple is transparent and the edges stay smooth, with no purple fringe.
- Stacked on the background, the layers rebuild the logo exactly: zero difference on every pixel the hands and sparks cover. The script checks this and fails otherwise, and a separate check of the PNG files gave the same result. Bare background pixels differ from the flat colour by at most 11, which is noise from the original JPEG compression.

**A bug I fixed on the way:** on web the sparks never appeared; they now pop in as intended.

**Verification:** I rendered frames (start, mid-slide, clasp, shake, sparks, fade) and screenshots of the real web build, and looked at them. Each hand reads as a hand in every frame. The frame images were not committed.

**Tests:** all pass.
- Typecheck and lint are clean.
- Unit tests: 692 pass, 0 fail, including new tests for the motion and the layer split.
- The intro end-to-end test passed 15 of 15 runs in Chrome. I didn't run it in WebKit.
- The iOS and Android bundles build and expo-doctor passes 20/20.

**Still open:** the owner needs to try it on a phone. I didn't regenerate the icon assets; the Android icon background still uses #35136A.
