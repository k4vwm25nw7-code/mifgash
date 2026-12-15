Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Implement section 4 "טיוטת וואטסאפ" of docs/proposals/pro-ops-proposal.md (read the whole doc first). From the dashboard, for a lesson tomorrow, a reschedule, or a cancellation, the pro taps a button that opens WhatsApp (wa.me / whatsapp:// deep link) with a prefilled Hebrew message containing the correct date, time and student name, to the phone saved on the student card or booking. The pro sends it themselves; the app never sends messages automatically and there is no messaging provider. Hide the button when no phone is saved. Unit tests for message text and date/time formatting (Asia/Jerusalem). PR title: "WhatsApp message drafts for pros".


---
## Result (2026-12-15 21:50)
Status: success, engine: $e, turns: n/a, cost: n/a, 23 min

I'll start by reading the proposal and the WhatsApp-draft section, then implement the dashboard button that opens a prefilled Hebrew message.The draft is a dashboard button that opens WhatsApp with a ready Hebrew message. I'll look at the existing link helper, dashboard, and how student phones are stored.The branch is already on the latest main. I'll add the draft text and the dashboard button that opens WhatsApp only when a phone is saved.WhatsApp drafts are on the dashboard for regular students. A pro opens a prefilled Hebrew message for tomorrow's lesson, a cancellation, or a move, then sends it themselves.

The date and time are Israel time, and the name is the student's. On the web the button is a `wa.me` link; in the app it is `whatsapp://`. A parent number is used when one is saved, otherwise the student's number. With no saved number the WhatsApp button is hidden and the same text can be copied. App bookings have no student phone, so they stay on the existing email notices.

- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/163
- **Merged:** yes (squash). No migration, and the PR had no required checks.
- **Migration applied:** no
- **Tests:** `tsc` and `expo lint` clean. Unit tests 522 passed. Playwright `tutor-students` 4 passed on Chrome and 4 passed on WebKit.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded (run 49631348332).
- **Public search:** 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`) and nothing else. `cleanup:test-users` deleted 0 users.WhatsApp drafts for pros are merged and live.

https://github.com/k4vwm25nw7-code/mifgash/pull/163

The dashboard opens a prefilled Hebrew WhatsApp message for tomorrow's lesson, a move, or a cancellation. The pro sends it. With no saved phone, that button stays hidden. Deploy to Cloudflare Pages on main succeeded, and public search still shows the 13 demo tutors plus "בדיקה בדיקה".
