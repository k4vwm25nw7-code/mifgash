Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: opus
TASK: Add rich Open Graph / WhatsApp link preview for shared pro profile links (https://mifgash-il.pages.dev/t?id=... and default site root):
1. Create a clean branded 1200x630 static OG preview image (e.g. public/og-leenk.png or assets exported into dist/og-leenk.png) using the exact intact Leenk logo (assets/brand/logo-source.jpg — never recolor or alter the logo artwork) on deep purple #34116B with crisp "Leenk" branding, and ensure Cloudflare Pages serves it at /og-leenk.png.
2. Add default Open Graph & Twitter Card meta tags (og:title, og:description, og:image, og:type, og:locale="he_IL", twitter:card="summary_large_image") to the web HTML shell (+html.tsx or web template).
3. Add a Cloudflare Pages Function (e.g. functions/t.ts or functions/_middleware.ts — check how Cloudflare Pages deploy in .github/workflows/deploy.yml builds and deploys dist/ and functions/ so it actually runs in production!) that intercepts requests to /t?id=<id> (especially social crawlers like WhatsApp, Telegram, Facebook, iMessage, and regular requests without breaking SPA routing), fetches ONLY public approved non-test tutor display info (name, subjects/profession, city/online, public avatar URL if safe — NEVER private fields like phone/email/test rows) via Supabase public REST/RPC, and rewrites the HTML <title>, og:title ("<name> · Leenk"), og:description (e.g. subjects + "קביעת שיעור בקליק ב-Leenk"), and og:image (tutor avatar if valid public HTTPS image or /og-leenk.png fallback) using HTMLRewriter with proper HTML escaping. Gracefully falls back to default Leenk OG tags on missing/invalid/unapproved IDs or network errors without ever breaking page loads.
4. Write unit tests for the OG tag builder, HTML escaping, and fallback behavior, verify Cloudflare Pages deploy includes the function and /og-leenk.png, pass tsc, lint, unit tests, and pr-checks.yml, squash-merge to main, and confirm Cloudflare Pages deploy succeeds.


---
## Result (2026-12-18 01:01, lane, claude, attempt 1)
Status: success, engine: claude, turns: 42, cost: $1.6306068000000002, 10 min

e is serving it.

**What changed**
- **New preview image:** `public/og-leenk.png` (1200x630) shows the unchanged Leenk logo, scaled only, with "Leenk" and the tagline "מוצאים מורה פרטי. בקליק." on #34116B. `node scripts/make-og-leenk.mjs` regenerates it.
- **Default tags:** the site's default Open Graph and Twitter tags now point at `/og-leenk.png`. They're defined once in the new `src/lib/ogTags.ts`, which both the web page template (`+html.tsx`) and the profile-link function read.
- **Profile-link function:** `functions/t.ts` handles `/t?id=`. I also added `functions/tutor.ts` for `/tutor?id=`, the address that ends up in the browser after a short link, which the brief didn't ask for. For an approved, non-test pro the function reads only public fields (name, subjects, city, online, and the pro's own photo URL) and rewrites:
  - the page title: "<name> · Leenk"
  - the description: subjects · place · "קביעת שיעור בקליק ב-Leenk"
  - the image: the pro's photo if it is their own file in the app's photo storage, otherwise `/og-leenk.png`

  All values are HTML-escaped. If the id is bad or unknown, the pro isn't approved, or the lookup fails (1.5 s timeout), the normal page is served. The deploy setup didn't need changing; the deploy log shows "Uploading Functions bundle".
- **No migration.**

**Tests and checks**
- Unit tests: 729/729 pass, including the new `tests/unit/ogTags.test.ts` (escaping, photo allow-list, tag builder, fallbacks). Typecheck, lint and `build:web` pass.
- pr-checks.yml passed, both before and after the final rebase.
- Live check after deploy: `/og-leenk.png` returns 200 image/png. A demo pro's `/t?id=` shows their name and photo, and a bad id falls back to the default tags.
- Public search shows exactly the 13 demo pros plus "בדיקה בדיקה" (502eec57…). The test-user cleanup deleted 0.

**Result**
- PR: https://github.com/k4vwm25nw7-code/mifgash/pull/256
- Merged: yes (squash).
- Migration applied: none needed.
- Deploy: the "Deploy to Cloudflare Pages" run on main succeeded.

**Open**
- **Profile load time:** the lookup runs on every `/t` and `/tutor` visit, not just for link-preview bots. That adds one public database read (about 100 ms, at most 1.5 s) before those pages load. I chose this because detecting the bots reliably is hard.
- **Old preview image:** `public/og-image.png` still shows the old "מפגש" branding. Nothing in the site's pages uses it now; `scripts/make-brand-assets.mjs` still reads and rewrites it. I left it in place.
