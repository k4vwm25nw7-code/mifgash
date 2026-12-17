Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude

TASK: Visual consistency pass so the app looks fully professional before store builds. Gilad spotted on iPhone (home screen, category tiles row: לימודים, מוזיקה, כושר...) that the fitness tile's dumbbell icon and its caption are not aligned like the other tiles (icon size/vertical position and caption baseline differ). Fix that first: root cause with file:line (likely icon glyph metrics/size or per-tile style), make all category tiles share one fixed icon box and caption alignment.
Then hunt for more gaps of the same kind across every screen: render each main screen with Playwright at iPhone viewport (390x844, RTL) signed out and signed in (student and pro test users with this brief's unique prefix), and check icon/text alignment, uneven tile/card heights, clipped or wrapped Hebrew text, inconsistent paddings/radii/font sizes between sibling elements, misaligned RTL icons/chevrons, buttons with different heights in the same row, empty states, overlapping elements near the bottom tab bar/safe areas. Fix every clear inconsistency (no redesigns, no new colors or components, keep the current look; this is consistency, not a new design). Add a Playwright visual check for the category row (equal icon boxes). Upload before/after screenshots of each fixed spot to $RUNNER_TEMP/visual-polish/ (artifact). Merge when green. Final message: list of every fix (screen + what) in plain English.


---
## Result (2026-12-17 08:08, lane, claude, attempt 1)
Status: success, engine: claude, turns: 113, cost: $4.1779536, 22 min

amily, booking, join wizard, my students, tutor page):** the thin text "›" is now the same chevron icon used elsewhere, mirrored for RTL. It now matches the heart button next to it.
4. **Dashboard "התלמידים שלי" card and the rows on the my-students screen:** the text "‹" is now the chevron icon used on the profile rows.
5. **My lessons, "השיעור הבא" card:** same chevron change.
6. **Family, add student:** the field was half width with the button dropping below it. Both now span the card like the name form above.
7. **Dashboard week calendar:** the grey header strip now also covers the corner above the hour column, which used to be white.
8. **Profile, WhatsApp updates row:** it was indented from its section title and now lines up with it.

I checked every main screen at 390x844 signed out, as a student and as a pro (test users prefixed `test-vp150-`, deleted afterwards). These sibling differences I looked at and left alone because they are deliberate: the smaller דיווח/חסימה buttons, and the dimmer icon on the "אצלי בבית" toggle when it is off.

**Tests:**
- New Playwright check `tests/e2e/category-tiles.spec.mjs` measures icon box size, icon top, caption top and tile height across the three tiles. With the old `flex-end` it fails; with the fix it passes.
- Unit tests: 603/603 on the branch, 609/609 on merged main.
- Playwright: 26/26 (category-tiles, fitness, family, tabs, tutor-students, browse, not-found), and category-tiles plus tabs again on merged main.
- Typecheck, lint (no errors), iOS and Android exports and the secret scan all pass.
- No database change, so I didn't run the RLS tests.

**Results:**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/204, squash-merged. pr-checks passed on the rebased head.
- **Migration:** none.
- **Deploy:** "Deploy to Cloudflare Pages" succeeded.
- **Live search:** shows exactly the 13 demo tutors plus "בדיקה בדיקה" (502eec57…), and `cleanup:test-users` found nothing left to delete.
- **Screenshots:** before/after pairs for all 8 fixes (9 pairs) are in `$RUNNER_TEMP/visual-polish/`.

**Open items:**
- Another lane merged #202 (wording changes) in the few seconds between my last rebase and the merge. GitHub merged without conflicts, and merged main passes typecheck, lint, unit tests and my new spec. But pr-checks did not run on that exact combination.
- The `pull_request`-triggered pr-checks runs on the PR show "action_required" (waiting for approval). The manually dispatched runs are the ones that passed.
