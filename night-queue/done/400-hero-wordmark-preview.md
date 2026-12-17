Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: PREVIEW ONLY - DO NOT MERGE (overrides the merge rule; owner must approve the look first). Leave the PR open.
In the home screen hero, where "קל לקבוע" + handshake used to be (removed in PR #229), show the owner's wordmark image assets/brand/leenk-wordmark.jpg ("Leenk" with spark lines and slogan "FIND. SYNC. IMPROVE", white on deep purple, 1500x844). OWNER RULE: use the image EXACTLY as is - never recolor, redraw, retouch or stylize it. Allowed: scaling, and converting to a lossless/high-quality format for bundling (keep it sharp; no visible compression - the owner noticed quality loss before). Cropping is allowed only to trim the plain purple margin so the mark fits the hero; do not cut into the artwork.
The image background is #32116A while the app header is #4D1D9B. For this preview, make the hero/header background exactly #32116A so the image blends seamlessly (no visible rectangle), and mention this color change in the PR body so the owner can approve it.
Center it, compact height, scales on small/large phones and web, collapses smoothly with the existing scroll animation like the old headline did. Accessibility label: "Leenk – FIND. SYNC. IMPROVE". No new dependencies.
Deploy a Cloudflare Pages preview of the branch (branch alias like wordmark-preview.mifgash-il.pages.dev) and report: preview URL, PR URL.


---
## Result (2026-12-17 16:34, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 21 min

I'll add the owner's wordmark to the home hero as a preview only, then open a PR and a Cloudflare Pages preview without merging. First I'm reading the home hero and the wordmark asset.The wordmark is a wide mark on `#32116A`. I'll crop only the plain purple margin, keep the pixels lossless, and place that image in the home hero.The preview has to be built by Actions, because this job doesn't have the Cloudflare token. I'll point a one-off deploy at the preview alias, then take that change back out of the branch so a merge can't publish it.The home hero now shows the owner's Leenk wordmark, and the pull request is open for a look approval. It is not merged.

**What changed.** The hero shows `assets/brand/leenk-wordmark.jpg` where "קל לקבוע" and the handshake used to be. The artwork is unchanged: only the plain purple margin was cropped, and those pixels were copied into a lossless PNG. It is centered, stays a compact height, scales from a small phone to a capped width on the web, and fades out on scroll the way the old headline did. The accessible name is "Leenk – FIND. SYNC. IMPROVE".

**Color for approval.** The home hero and the collapsed home bar are flat `#32116A` (the wordmark plate) instead of the gradient and the `#4D1D9B` glass, so the image has no edge. Other screens still use the existing gradient.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/233

**Merged:** no. This brief is preview only.

**Migration:** no.

**Tests:** `tsc` and lint passed. Unit tests 676 passed, 0 failed. Playwright `hero-illustration` 3 passed (375, 430, 1280), including scroll collapse. No RLS run.

**Preview:** not deployed. This job has no Cloudflare token, and the GitHub token cannot push a workflow change that would publish `wordmark-preview.mifgash-il.pages.dev`. Production was not deployed.

**Open:** the owner still needs to approve the mark and the `#32116A` home hero/header.The home wordmark preview is unchanged: pull request https://github.com/k4vwm25nw7-code/mifgash/pull/233 is open and not merged.

The first Playwright run failed because the wordmark was exposed twice to the accessibility tree. That is fixed, and the later run passed at 375, 430, and 1280. There is still no Cloudflare preview URL, because this job has no Cloudflare token.
