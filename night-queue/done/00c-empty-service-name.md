Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: In the pro services editor ("הוספת סוג אימון" / add-service form, also in the become-pro wizard if it shares the component), the name field "שם" shows "אימון אישי" (or a category-specific name) as a default/placeholder. Gilad wants it EMPTY: no prefilled value and no placeholder text, in every category. Keep validation (name required on add) with a clear Hebrew error if empty. Update tests. No migration. PR title: "Empty service name field".


---
## Result (2026-12-16 06:43)
Status: success, engine: $e, turns: 22, cost: $0.648738, 13 min

I removed the prefilled placeholder from the service name field, merged the PR, and the deploy succeeded.

**What changed:** The service name field now starts empty with no placeholder text in every category. Before, it showed "אימון אישי" or "שיעור פרטי" in the services editor on the availability page (label "שם"), and "השם שיופיע ללקוחות" in the become-pro wizard (label "שם השירות"). The two screens use separate fields, so I changed both. The name is still required: adding a service without one shows "יש לתת שם לשירות". I added checks to the fitness e2e test that, in both places, the field is empty, has no placeholder, and shows that error when you try to add a service without a name.

- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/166, "Empty service name field"
- **Merged:** yes (squash). The repo runs no automatic checks on PRs, so I merged on the local results below.
- **Migration:** none.
- **Tests:**
  - Typecheck passes.
  - Lint shows 0 errors and 1 warning; the same warning is on main, in `src/app/(tabs)/index.tsx`.
  - Unit tests: 532 of 532 pass.
  - Playwright (`fitness.spec.mjs` and `tutor-edit.spec.mjs`): 11 of 11 pass.
  - The secret scan is clean.
  - I didn't run the RLS tests, since there's no migration.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded.
- **Live search:** it lists 14 tutors, which matches the 13 demo tutors plus "בדיקה בדיקה". I confirmed "בדיקה בדיקה" is in the list but didn't check the other 13 one by one.
- **Test users:** `cleanup:test-users` deleted 0.

Nothing is left open.
