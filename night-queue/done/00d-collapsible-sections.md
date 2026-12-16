Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

Task: Pro "זמינות" tab (the screen with sections like "שעות פעילות שבועיות", "סוגי שיעורים ומחירים", "ימי חופש" and the other settings cards) is too long. Turn EVERY section card on that screen into a collapsible accordion: collapsed by default, showing only a header row with the section title, a one-line summary of the current state (e.g. "4 סוגים · החל מ-₪100" or "ללא תשלום"; "א׳–ה׳ · 06:00–21:00", "שישי ושבת סגור"; "אין ימי חופש" / "2 ימי חופש"), and a chevron; tapping the header expands the full current content (editing exactly as today). Several sections may be open at once; keep state local (no persistence needed). Smooth expand/collapse with Reanimated or LayoutAnimation already in the project (no new dependency), accessible (accessibilityRole button, expanded state), RTL correct. If a section has a validation error or the pro arrived via a deep link to it, open it. Apply the same accordion to the identical sections in the become-pro wizard only if it shares the components AND it does not hide required steps (otherwise leave the wizard as is). Unit tests for summary text; update Playwright specs that interact with these sections (expand first). No migration. PR title: "Collapsible sections on availability screen".


---
## Result (2026-12-16 07:54)
Status: success, engine: $e, turns: 53, cost: $2.2160150000000005, 70 min

ader shows the title, a one-line summary of what is saved, and a chevron. Summary examples: `א׳–ה׳ 06:00–21:00 · שישי ושבת סגור`, `4 סוגים · החל מ-₪100`, `5 ימי חופש`, `אישור ידני · עד 30 ימים מראש · ביטול עד 24 שעות לפני`.
- **Opening:** tapping the header opens the same editing as before. Several sections can be open at once, and nothing is saved between visits. The section opens with a fade and rise using the project's existing animation, and the chevron turns. The header is a button that reports its open state. I checked the layout in RTL with screenshots.
- **Opened automatically:**
  - If weekly hours or lesson types are empty, that section opens on arrival, since a pro can't be booked without them.
  - No link pointed at a single section, so I added one: `/availability?section=hours,types,off,rules` opens the sections it names. The screenshot script uses it.
  - Validation errors only appear after pressing a button inside an open section, so a section with an error is already open.
- **become-pro wizard:** left as is. It doesn't share these components; it only links to `/availability`.
- **Tests:** I added unit tests for the summary text and open/close logic, and updated the `tutor-edit` and `fitness` Playwright specs to open a section before using it. No migration.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/167 (title "Collapsible sections on availability screen")
**Merged:** yes, squash-merged. No migration, and the repo has no CI checks on PRs, so the merge rested on the local results below.
**Migration applied:** none needed.

**Tests**
- `tsc` and lint: clean, apart from one warning that was already there in `index.tsx`.
- `npm test`: 544 passed, 0 failed.
- Playwright, Chrome only, `--workers=1`: `tutor-edit`, `fitness` and `tabs` all passed (15/15). The config has no WebKit project, so WebKit wasn't run.
- `test:rls`: 219 passed, 0 failed. The first attempt hit the time limit and was stopped; the second run finished.
- `expo-doctor` 20/20, iOS and Android prebuild and export, and the secret checks all passed.

**Deploy:** "Deploy to Cloudflare Pages" on main succeeded. Live search shows "נמצאו 14 מורים": the 13 demo tutors plus "בדיקה בדיקה" (502eec57…), and nothing else.

**Cleanup:** `cleanup:test-users` deleted 128 users. Most of them were likely left by the RLS run that was stopped before it could clean up.

**Open:** nothing blocking. On a phone, the booking-rules summary gets cut off with an ellipsis on the collapsed card.
