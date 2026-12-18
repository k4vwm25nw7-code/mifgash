Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
AFTER: 1070-e2e-promised-flows
TASK: Produce current Google Play phone screenshots of Comen while GitHub Actions is still free. Gilad wants to progress on the Play upload during Dec 19, 2026.

Use scripts/screenshots.mjs (including --store if that flag produces store sizes) or the existing screenshot path. Capture the current UI: home with COMEN and no header logo, search, a professional profile, booking, the student lessons screen without "הוספה ליומן", the professional dashboard, and the profile including alerts and the "צור" button. Do not capture a family switcher; family accounts were removed.

Save the images under store/screenshots/android/ and add a one-line index in store/screenshots/README.md naming each file and screen. If a Play feature graphic (1024x500) can be made from the existing handshake icon and the COMEN wordmark without inventing a new logo, add store/screenshots/feature-graphic.png. Do not change app UI.

Do not upload to Google Play. Commit the images through a PR and squash-merge only if pr-checks.yml passes.


---
## Result (2026-12-18 22:36, lane, claude, attempt 1)
Status: success, engine: claude, turns: 83, cost: $2.7092427999999997, 19 min

fgash/pull/318, squash-merged after the PR checks passed twice (before and after the last rebase on main).
- **Migration:** none.
- **Tests:** typecheck and lint clean, unit tests 765 passed and 0 failed. No Playwright or database tests were run, since the app and database are unchanged.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded. Live search shows 14 approved pros: the 13 demo tutors plus Gilad's profile (502eec57…).
- **Test-user cleanup:** ran it; it deleted 0 users.

**What's in `store/screenshots/`:**
- `android/` holds seven 1080x1920 shots:
  - home with the COMEN header and no logo
  - the search filter sheet
  - a pro's profile
  - booking (picking the day and time)
  - "השיעורים שלי"; the run checks that "הוספה ליומן" is not on screen
  - the pro dashboard
  - the profile with "ההתראות שלי" and the "צור" button

  There is no family switcher anywhere.
- `feature-graphic.png` is 1024x500: the existing handshake logo, unchanged, next to the COMEN wordmark in the app's header font, on the logo's purple. A new `scripts/make-feature-graphic.mjs` regenerates it.
- `README.md` has one line per file.

**Changes to `scripts/screenshots.mjs --store`:** no app UI changed, but the script had fallen behind the app. It waited for "Comen" while the header now says "COMEN", the opening handshake animation covered the screen, and several newer data requests had no local test data. It now:
- waits for "COMEN";
- turns on reduced motion so the opening animation is skipped;
- answers those newer requests (blocks, the WhatsApp prompt, Google Calendar status, in-app notices, the pro's student list) with empty local data.

AGENTS.md is updated to match.

**Choices to check before uploading:**
- **Demo pros are shown as bookable.** The real app doesn't let anyone book a demo pro, so without this there would be no booking screen to capture. Their names still carry "(דמו)", so the shots stay honest. All of this is local fake data; nothing was written to the live site.
- **The dashboard and lessons shots use a made-up pro name, "מיכל שגיא".** The usual placeholder name reads "מורה לצילום מסך" (screenshot tutor), which would look wrong in a store listing.
- **The "booked via a parent" line from the family feature is left off the dashboard shot.**

**Still open:** the regular (non-store) 23-screenshot run fails on its second image. Its expected text says "מורים" where the app now says "בעלי מקצוע". That was broken before this brief and I didn't fix it here.
