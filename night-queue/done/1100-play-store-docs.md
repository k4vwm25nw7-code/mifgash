Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
AFTER: 1070-e2e-promised-flows
TASK: Prepare the Google Play submission materials while the GitHub repo is still public, so the free Actions quota is used before the repo is made private again tomorrow. Gilad wants to progress on the Google Play upload during Dec 19, 2026. Do not make the repo private, do not submit anything to Google Play, and do not start a paid build.

Update docs/STORE-SUBMISSION-PACK.md, docs/store-listing.md and store/listing.md so they match the app as it is now:
- Brand is Comen. Remove leftover Leenk or Mifgash product names from user-facing listing copy. Internal ids stay.
- Family accounts were removed. Drop family-switcher screenshots and any family wording from the listing and shot-list.
- Public links still point at https://mifgash-il.pages.dev in the live app, and PR #300 moves them to https://comen-il.pages.dev. Do not change app URLs in this brief. In the docs, say which URL currently loads for privacy, terms, contact and account deletion, and note that the redirect from mifgash-il waits until Google branding verification on Dec 19, 2026 at 18:48 Israel time.
- Re-read src/app/privacy.tsx. If it already describes phone and WhatsApp updates, delete the stale section "פער מול מדיניות הפרטיות" in docs/store-listing.md.
- Refresh the Google Play Data safety answers from the current code: phone sign-in, name, bookings, WhatsApp/email updates, no ads, no tracking.
- Add a short Play checklist for tomorrow: repo private first, rotate the store-review login codes only after the repo is private, closed testing needs 12 testers for 14 days, and the Android build. Do not put secrets or real reviewer codes in the docs.

Docs only unless a test asserts the old listing text. Squash-merge only if pr-checks.yml passes.


---
## Result (2026-12-18 22:30, lane, claude, attempt 1)
Status: success, engine: claude, turns: 41, cost: $1.9462587999999996, 13 min

gle Play.

**What changed** (docs only; no app code or URLs touched):
- **`docs/store-listing.md`**:
  - Took the family wording out of the full description and the age and privacy tables.
  - Rebuilt the Play Data safety answers from the current code: phone sign-in (required), name, bookings, WhatsApp updates only after the user agrees (email or in-app otherwise), no ads, no tracking.
  - It also notes Google Calendar sync: on the website only, it writes lessons into the user's calendar and never reads it.
  - Deleted the "פער מול מדיניות הפרטיות" section, because `src/app/privacy.tsx` already describes the phone and WhatsApp updates.
  - Added a section saying which URLs load.
- **`docs/STORE-SUBMISSION-PACK.md`**:
  - New short checklist for Dec 19: make the repo private first, rotate the store-review login codes only after that, build for Android, then closed testing with 12 testers for 14 days.
  - New URL table.
  - Removed the family-switcher screenshot, so the shot list is now the 5 screens the screenshot script makes.
  - Removed the family lines from the Hebrew and English copy.
- **`store/listing.md`**: rewritten. It still described email magic-link sign-in and contained the reviewer test phone numbers. It is now a short summary that points to the other two docs, with no numbers and no codes.

**URLs:** PR #300 merged while I was working, so on main the app links now point to https://comen-il.pages.dev. I changed the docs to say so. Today `/privacy`, `/terms`, `/contact` and `/delete-account` load the same build on both hosts. The redirect from mifgash-il waits until the Google branding verification on Dec 19, 2026 at 18:48 Israel time. The docs recommend pasting the comen-il URLs into the store forms. `/delete-account` works signed out, so it can be the Play account-deletion URL.

**Results:**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/317, squash-merged.
- **Checks:** pr-checks passed after each of three rebases. Locally: typecheck and lint clean, unit tests 768 passed and 0 failed, secret scan clean.
- **Migration:** none.
- **Deploy:** the "Deploy to Cloudflare Pages" run passed for both projects.
- **Live search:** 13 demo tutors plus "בדיקה בדיקה" and nothing else.
- **Test users:** `cleanup:test-users` deleted 0.

**Still open:** `STORE.md` was not in this brief and still has family wording and the reviewer test phone numbers (050-9990040 and 050-9990041). These are better removed before the repo goes private or soon after.
