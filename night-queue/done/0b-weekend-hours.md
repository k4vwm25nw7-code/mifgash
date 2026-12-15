Common rules: read AGENTS.md first. Phase 2 spec is in docs/proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Small change in the become-pro wizard step "שעות פעילות" (fitness templates, and any other category template with the same presets). Current preset chips: "בקרים א׳-ה׳ 06:00-10:00" and "ערבים א׳-ה׳ 17:00-21:00". Add a weekend preset chip labeled "סופ״ש ו׳ 08:00-14:00, ש׳ 19:00-22:00" that, like the others, adds two weekly availability windows: Friday 08:00-14:00 and Saturday 19:00-22:00 (Saturday is evening only) and can be edited later. Make sure Friday/Saturday availability works end to end (saved, shown in the pro calendar, bookable, and counted by the "this week" filter). No other changes. PR title: "Weekend hours preset".
ALSO in the same PR: remove the "הורדת קובץ יומן" (download .ics calendar file) option everywhere it appears; keep only the Google Calendar option. Delete the now-unused .ics code and its tests (no dead code).


---
## Result (2026-12-15 10:14)
Status: success, turns: 55, cost: $2.0239330000000004, 63 min

Both changes are merged and deployed in PR #149: https://github.com/k4vwm25nw7-code/mifgash/pull/149

**What changed**
- **Weekend preset:** the "שעות פעילות" step in the become-pro wizard has a new chip, "סופ״ש ו׳ 08:00-14:00, ש׳ 19:00-22:00". It adds two weekly windows, Friday 08:00-14:00 and Saturday 19:00-22:00, which can be edited later in the availability screen. I added it to the fitness template only. Fitness is the only category with the mornings/evenings presets; academic and music use afternoons/evenings.
- **Friday/Saturday end to end:** the existing code already handled Friday and Saturday, so it needed no changes. New tests confirm the hours are saved, shown on the availability screen, offer matching slots on the server and in the app, can be booked (a Saturday 19:00 booking succeeds and takes the slot), and count for the "פנוי השבוע" filter.
- **.ics removed:** the "הורדת קובץ יומן (.ics)" option is gone from my lessons and the dashboard; only the Google Calendar link remains. I deleted the .ics code, the native share-sheet path and their tests. I also removed `expo-sharing`, which nothing else used, and updated the README and store listing text that mentioned .ics.

**Merged:** yes, by squash. The PR has no CI checks configured, so the merge rested on the local runs below, and it has no migration. No migration was applied.

**Tests**
- Typecheck and lint: clean.
- Unit tests: 447/447 passed.
- RLS/DB tests against the live project: 202/202 passed, including the new weekend test.
- Playwright (fitness and lessons specs, `--workers=1`, port 8081): 11/11 passed.
- Web, iOS and Android exports, prebuild on both platforms, expo-doctor (20/20) and the secrets check all passed.

**Deploy:** "Deploy to Cloudflare Pages" on main finished with success.

**Live check:** public search shows 14 approved tutors: the 13 demo tutors plus "בדיקה בדיקה" (`502eec57-…`), nothing else.

**Cleanup:** `cleanup:test-users` deleted 268 leftover test users.

Nothing is left open.
