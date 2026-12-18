Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
ENGINE: claude

TASK: Gilad chose to move the public site from https://mifgash-il.pages.dev to https://comen-il.pages.dev, so public links no longer say mifgash.

Already done: Cloudflare Pages project `comen-il` exists, subdomain comen-il.pages.dev. Do not delete the old project mifgash-il.

Do:
- Change public web URLs that users see or that the app, emails, share links, OG tags, and docs use, from https://mifgash-il.pages.dev to https://comen-il.pages.dev. Includes src/lib/config.ts PUBLIC_WEB_URL, og tags, Google Calendar PROFILE_RETURN_ORIGIN, unsubscribe links, notice links, app.json associatedDomains and Android intent host, and store/docs URLs.
- Keep internal ids unchanged: repo name, scheme mifgash://, bundle id com.mifgash.app, Cloudflare old project name until redirect is in place.
- Allow BOTH origins while old links still exist: CORS / ALLOWED_ORIGIN in contact, google-calendar-auth, google-calendar-sync, unsubscribe-tutor-alert, and the Supabase auth redirect allowlist. Add https://comen-il.pages.dev without removing https://mifgash-il.pages.dev.
- Deploy workflow: deploy production to Pages project comen-il. Also keep the old host working as a redirect to the same path on https://comen-il.pages.dev, so links already sent do not break. A _redirects file on the old project, or a second deploy of a redirect-only site to mifgash-il, is fine. Do not delete mifgash-il.
- Update tests that assert the public URL.
- WhatsApp template JSON may contain the old URL. Update the stored copy, but do not resubmit templates to Meta.
- If Supabase auth redirect URLs must be updated in the dashboard/API, do it if you have access; otherwise report that it is still open.

Done when https://comen-il.pages.dev serves the app, public links generated by the app use comen-il, and https://mifgash-il.pages.dev redirects to the matching comen-il path. Report whether Google Calendar return and CORS accept the new origin. Note: the Google Cloud OAuth authorized JavaScript origin may still list only mifgash-il.pages.dev; report that Gilad should add https://comen-il.pages.dev there if needed. Do not change Google Cloud yourself.


---
## Result (2026-12-18 19:09, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 17 min

, and deploy reference.The public host moves to `comen-il.pages.dev`. CORS and the auth allow-list will keep the old origin so existing links still work, and the old Pages project will redirect.Public links in the app now use `https://comen-il.pages.dev`. The pull request is open and not merged, because this token cannot update the deploy workflow.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/300  
**Merged:** no. Pushing `.github/workflows/deploy.yml` is rejected (GitHub App has no `workflows` permission; the contents API returns 403). Merging now would make the next deploy serve comen links from `mifgash-il` while `https://comen-il.pages.dev` is still HTTP 522 and the old host would not redirect. The required workflow change is in the PR body: deploy `dist` to project `comen-il`, and deploy `deploy/mifgash-il-redirect/` to `mifgash-il` (path-preserving 301). Do not delete `mifgash-il`.

**What changed:** `PUBLIC_WEB_URL`, Open Graph, share links, notices, unsubscribe, Google Calendar return, associated domains, and the Android intent host now use comen-il. Scheme `mifgash://` and bundle id `com.mifgash.app` are unchanged. CORS in contact, google-calendar-auth, google-calendar-sync, and unsubscribe accepts both Pages origins and localhost. WhatsApp template samples in the repo use the new URL; nothing was sent to Meta.

**Migration:** none.

**Auth allow-list:** updated (5 URLs). Both `comen-il.pages.dev` and `mifgash-il.pages.dev` are listed, plus `mifgash://`. `site_url` is still `mifgash-il.pages.dev`.

**Tests:** `tsc`, lint, and unit tests passed (751 passed, 0 failed). `pr-checks.yml` on the branch passed (run 50345769875). Playwright unsubscribe and the contact suite were not run against live functions, because those still use the old host. No RLS run (no migration). Cleanup deleted 0 test users.

**Live:** `mifgash-il.pages.dev` is still 200 and does not redirect. `comen-il.pages.dev` is HTTP 522. Contact CORS from comen-il is 403; from mifgash-il it is 204. Edge functions are not deployed, so live Calendar returns and notice links still use mifgash-il. The code in the PR points them at comen-il.

**Google Cloud:** not changed. Add `https://comen-il.pages.dev` as an authorized JavaScript origin next to `https://mifgash-il.pages.dev`.

**Still open:** land the deploy workflow change, deploy the four edge functions plus `send-tutor-notices`, then run Deploy to Cloudflare Pages and confirm comen-il serves the app and mifgash-il redirects.
