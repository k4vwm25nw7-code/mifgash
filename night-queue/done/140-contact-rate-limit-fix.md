Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude

TASK: Security fix (medium finding from the security audit): the contact form rate limit can be bypassed via the x-forwarded-for header. Likely location: supabase/functions/contact/index.ts around lines 75-78, which falls back to the first x-forwarded-for hop when cf-connecting-ip is missing. 1) Reproduce and state the root cause with file:line before changing code. 2) Write a failing test first (unit test of the client-IP selection). 3) Fix: derive the rate-limit key only from the platform-provided trusted client IP (cf-connecting-ip on Supabase's edge gateway); never trust x-forwarded-for or x-real-ip from the caller. Requests without a trusted IP share one bucket ('unknown'). Make sure legitimate web callers from the Pages site still get their own per-IP bucket (check that the Supabase gateway sets cf-connecting-ip; if you cannot confirm it, explain in the PR). 4) Keep the change small; no RLS/auth/permission changes. Deploy the edge function (supabase functions deploy contact) after merge if you can with the available token, and say whether it was deployed. 5) pr-checks green, merge per the merge rules. This repo is public: do not commit security reports or findings docs.


---
## Result (2026-12-17 07:01, lane, claude, attempt 1)
Status: success, engine: claude, turns: 29, cost: $0.870043, 8 min

t bypass, merged it, and it's live: both the `contact` function and the site are deployed.

**Root cause:** at `supabase/functions/contact/index.ts:77-78`, when `cf-connecting-ip` was missing, the function used the first `x-forwarded-for` hop to pick the rate-limit bucket. A caller can set that header, so they could choose their own bucket.

**What changed:**
- New `rateLimitIp(headers)` in `src/lib/contact.ts`, also copied to `supabase/functions/contact/contact.ts` (a unit test checks the two files match). It reads only `cf-connecting-ip`, never `x-forwarded-for` or `x-real-ip`. Requests without that header all share one `'unknown'` bucket.
- `index.ts` now calls it.
- New unit tests for it. They failed before the fix and pass now.
- One-line note in AGENTS.md.
- No migration and no RLS, auth or permission changes.

**Gateway check:** to confirm the gateway header, I deployed a temporary probe function on the live project and deleted it straight after (it now returns 404). It returned only true/false flags, never IP values.
- `cf-connecting-ip` was set on every request, including ones sent with the Pages site's Origin header, so each browser user from the site still gets their own bucket.
- A request that tried to send its own `cf-connecting-ip` was rejected by Cloudflare (error 1000).
- A forged `x-forwarded-for` did not become the first hop when I tested it. So on the live setup the bypass may have been hard to trigger, but the code no longer depends on that.

**Report:**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/198. It includes the "Brief: 140-contact-rate-limit-fix" line.
- **Merged:** yes, squash-merged as `32f5be1`. pr-checks passed on the branch after rebasing on latest main.
- **Migration:** none.
- **Tests:**
  - `npm test`: 601 passed, 0 failed.
  - `tsc` and secret checks: clean.
  - Lint: 0 errors, 1 warning that was already there before this change (`src/app/(tabs)/index.tsx:344`).
  - I didn't run the RLS or Playwright tests. With no migration or UI change, they weren't relevant.
  - I didn't run `test:contact`, because it sends real emails.
- **Edge function:** `contact` deployed from main. A CORS preflight returned 204 and a honeypot post returned 200, so no real message was saved or sent.
- **Site deploy:** "Deploy to Cloudflare Pages" passed on main.
- **Live search:** 14 approved tutors: the 13 demo tutors plus 502eec57 ("בדיקה בדיקה"), nothing else.
- **Test users:** `cleanup:test-users` deleted 0.
- **Open:** nothing.
