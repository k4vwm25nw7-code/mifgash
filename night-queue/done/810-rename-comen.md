Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: Rename the app brand from "Leenk" to "Comen" everywhere a user can see it. Owner decision (Dec 18, 2026): the brand is written exactly "Comen" — capital C, then lowercase. Never "comen", "COMEN", "Komen", and never a Hebrew transliteration.
Scope:
1. User-facing brand: app.json name and permission strings, locales (CFBundleDisplayName, app_name), +html.tsx title/meta, public/manifest.webmanifest name/short_name, document titles, the home wordmark text in src/app/(tabs)/index.tsx, share texts, calendar branding, email sender display name and email copy (including supabase/templates), notice/automation texts, privacy and terms pages, README, STORE.md, store/listing.md, docs/store-listing.md.
2. Store name becomes "Comen – מורים פרטיים". Remove the Leenk-only keywords "link" and "לינק", and remove "(לינק)" from descriptions and the website title/description. Do not add a Hebrew spelling of Comen. Keep the other existing keywords. iOS keywords stay within 100 characters.
3. Share preview image: public/og-leenk.png draws the word "Leenk". Regenerate an equivalent image with the word "Comen" by updating scripts/make-og-leenk.mjs (text only; keep the handshake logo, colors and tagline exactly as they are). Point og tags at the new image. Do not redraw, recolor or edit the logo images or the intro video. assets/brand/leenk-wordmark.jpg is a stored source image: do not edit it.
4. Do NOT change Twilio/Meta WhatsApp template contents, template names or SIDs, and do not submit anything to Twilio or Meta. In the PR body, list every WhatsApp template whose body still says Leenk or מפגש.
5. Do NOT change internal identifiers: slug, scheme, bundle id com.mifgash.app, package, EAS projectId, repo name, URLs/domains, DB names, migration files, calendar UID suffix.
6. Update unit/e2e tests that assert the old brand. If the email edge functions can be deployed with the available credentials, deploy them; otherwise say they still need a deploy. Do not change Supabase Auth dashboard settings; report if the live sender name still says the old brand.
7. Add nothing else. Verify the live site title and visible brand say Comen after deploy.


---
## Result (2026-12-18 16:34, lane, claude, attempt 1)
Status: success, engine: claude, turns: 33, cost: $1.2087722, 9 min

t mention the brand.
- **Store and site title:** the store name is now "Comen – מורים פרטיים". I removed the keywords `link` and `לינק` and every "(לינק)". The site title is now "Comen – מורים פרטיים". The iOS keyword lists are 82–85 characters.
- **Share image:** it is now `public/og-comen.png`, built by `scripts/make-og-leenk.mjs`. Only the word changed; the logo, colors and tagline are the same. I replaced `og-leenk.png` rather than keeping it, so old cached previews pointing at that file will break.
- **Not changed:** internal identifiers, URLs, the database, migrations, the calendar UID, the logo images, the video and `leenk-wordmark.jpg`.

**Results:**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/270. Merged yes (squash); pr-checks passed on a branch already up to date with main.
- **Migration:** none.
- **Tests:**
  - tsc and lint passed.
  - Unit tests: 740 passed, 0 failed.
  - The two e2e specs that check the brand: 7 passed.
  - expo-doctor: 20/20.
  - iOS and Android prebuild show the name Comen; both exports pass.
  - The web build and the secret checks pass.
  - I did not run the RLS tests, since nothing touches the database.
- **Deploy:** "Deploy to Cloudflare Pages" succeeded. The live page title is "Comen – מורים פרטיים", the Comen wordmark is visible, the page contains no "Leenk", and the share image points to `og-comen.png`.
- **Live search:** 13 demo tutors plus "בדיקה בדיקה" (502eec57…) and nothing else. `cleanup:test-users` deleted 0 users.
- **Email functions:** `send-tutor-notices` and `contact` are deployed. The Supabase command-line tool required an explicit confirmation flag to deploy to production; I added it because the brief allows deploying the email functions.

**Still open:**
- **Supabase Auth emails:** the sender name is "Leenk", and the confirmation, invite and magic-link subjects and bodies still say Leenk. The updated wording is in `supabase/templates/*.html` but has to be applied in the dashboard.
- **Calendar functions not deployed:** `google-calendar-auth` and `google-calendar-sync` have the new wording in the repo but I left them out because the brief only covered the email functions. Their calendar event text says "שיעור ב-Leenk" until they are deployed.
- **WhatsApp templates:** 14 templates still say Leenk in their text, all listed in the PR body. None says מפגש. I changed nothing at Twilio or Meta. The two unit tests that check template text still expect "Leenk" so they match the approved templates.
