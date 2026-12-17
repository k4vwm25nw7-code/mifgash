Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: Rename the app brand from "מפגש" / "Mifgash" to "Leenk" everywhere a user can see it. Owner decision: the brand is always written in English as "Leenk" (never transliterated to Hebrew, never "Link"/"לינק" as the name).
Scope:
1. User-facing brand: app.json name/displayName (keep slug, scheme, bundle id com.mifgash.app, package, EAS projectId unchanged), +html.tsx <title>/meta, public/manifest.webmanifest name/short_name, document titles, header/brand text, share texts, calendar (.ics) organizer/summary branding, email sender display name and email copy, notice/automation texts, privacy and terms pages, become-pro, push prompt, WhatsApp consent copy, README.
2. CAREFUL: "מפגש" is also a normal Hebrew word (a lesson session/meeting, e.g. "מפגש הבא", "מפגשים"). Only replace it where it is the brand name. Leave the common word alone. Check each occurrence.
3. Store: STORE.md, store/listing.md, docs/store-listing.md -> store name "Leenk – מורים פרטיים"; add to the iOS keywords field (100 chars max): link, לינק, מורה פרטי, שיעור פרטי, and Play description mentions "Leenk (לינק)" naturally once or twice. Website SEO: page title/description like "Leenk – לינק למורים פרטיים" so search engines connect both spellings.
4. Do NOT touch: Twilio/Meta WhatsApp template contents or SIDs (pending approval; list in the PR body which template texts still say the old name so they can be resubmitted later), internal identifiers, repo name, URLs/domains, DB names, migration files, logo images.
5. Update unit/e2e tests that assert the old brand. Add nothing else.


---
## Result (2026-12-17 15:23, lane, claude, attempt 1)
Status: success, engine: claude, turns: 34, cost: $1.4636749999999998, 7 min

 checks don't run them either.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded. The live page title is now "Leenk – לינק למורים פרטיים".
- **Live search:** shows the 13 demo tutors plus "בדיקה בדיקה" (502eec57-…) and nothing else.
- **Test-user cleanup:** `cleanup:test-users` deleted 0 users.

**What changed:**
- **App:** app name and the photo-permission text, the home-screen name, home screen wordmark and the app's screen title. Slug, scheme, bundle id, package and EAS projectId are unchanged.
- **Website:** title, description, og/twitter tags, the manifest and browser tab titles. The search description starts "Leenk (לינק)" so search engines link both spellings.
- **Texts:** share titles and share line, the "account deleted" banner, the calendar file's product name, privacy and terms pages.
- **Email:** sender name, sign-offs and wording in the notice and contact emails, and the three sign-in email templates.
- **Store and docs:** README, `STORE.md`, `store/listing.md` and `docs/store-listing.md` now use the store name "Leenk – מורים פרטיים". The iOS keywords now include link, לינק, מורה פרטי and שיעור פרטי (95 of 100 characters).

I left the ordinary word מפגש / מפגשים alone wherever it means a lesson session, for example "סוג מפגש" and "לקבוע מפגש". Calendar entries keep their old internal id (`@mifgash`), so lessons people already added to their calendars won't show up twice.

One test rule changed. The keywords test used to forbid any space, but the requested phrases "מורה פרטי" and "שיעור פרטי" contain spaces. It now only forbids spaces around commas.

**Still open:**
1. **Email server code:** the email changes are not live until the `send-tutor-notices` and `contact` functions are redeployed. The Cloudflare deploy doesn't do this, and the Supabase CLI isn't on this runner. The commands are in the README.
2. **Supabase Auth settings (live, outside the repo):** the email sender name is still "מפגש". The three sign-in email templates also need to be copied again from `supabase/templates/`. I didn't change these because they are auth settings.
3. **WhatsApp templates:** these still say מפגש and need resubmitting (listed in the PR body):
   - `mifgash_tutor_cancel_admin`
   - `mifgash_tutor_approved`
   - `mifgash_tutor_rejected`
   - `mifgash_family_tutor_account_deleted_v2`
   - `mifgash_lesson_reminder`
   - `mifgash_new_tutor_alert_v2`
   - `mifgash_tutor_weekly_digest`
   - `mifgash_admin_new_tutor`
   - `mifgash_admin_content_report`
