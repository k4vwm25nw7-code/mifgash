Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Implement section 2 "סימון בסוף השיעור" of docs/proposals/pro-ops-proposal.md (read the whole doc first, incl. "שלב ראשון מומלץ" and "בכוונה לא בונים"). Pros can mark each past lesson, both app bookings and regular (recurring) lessons, as: שולם במזומן / שולם ב-Bit / שולם ב-PayBox / לא הגיע / not marked (default). Marking is always optional. Store it in a NEW table/new columns behind a SECURITY DEFINER RPC with RLS matching existing patterns; do NOT change existing tutor_lesson_entries policies or the bookings status machine. Extend the existing PaymentToggle/set_booking_paid flow rather than duplicating it where possible. Hebrew UI, no slash forms. PR title: "Mark lessons paid or no-show".


---
## Result (2026-12-15 20:16)
Status: success, engine: $e, turns: n/a, cost: n/a, 50 min

I'll start by reading the proposal and the existing payment-marking flow so the new lesson status fits the current patterns.The mark stays optional and private to the tutor: bookings keep the existing payment RPC, and regular lessons get a new table so the status machine and entry policies stay as they are.The mark function’s “no entry yet” path can read an unassigned row. I’ll make that check explicit before applying the migration.Tutors can optionally mark a finished lesson as paid in cash, Bit, or PayBox, or as a no-show. Unmarked stays the default.

App bookings go through the existing `set_booking_paid` path. Bit and PayBox still show to the family. Cash and a no-show are stored in a new tutor-only table and do not change the booking status. Regular lessons use a new `tutor_lesson_marks` table and `set_lesson_mark`. The chips show on the dashboard for a finished lesson and on past lessons on the student card.

- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/160
- **Merged:** yes (squash). The migration adds tables and RLS only, and leaves existing policies, auth, and the booking status machine unchanged.
- **Migration:** yes. `0061_lesson_marks` is recorded. A second `db:apply` applied nothing.
- **Tests:** `tsc` and lint passed. Unit tests 498 passed, 0 failed. RLS 213 passed, 0 failed. Playwright `lessons.spec.mjs` 10 passed and `tutor-students.spec.mjs` 2 passed.
- **Deploy:** succeeded. [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49612080684) on main.
- **Live search:** 13 demo tutors plus בדיקה בדיקה (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`), and no one else.
- **Cleanup:** `cleanup:test-users` deleted 0 users.
- **Open:** nothing.The live database tests and the production deploy both finished successfully.

RLS tests: 213 passed, 0 failed. Deploy to Cloudflare Pages on main completed in about 3 minutes: https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49612080684
