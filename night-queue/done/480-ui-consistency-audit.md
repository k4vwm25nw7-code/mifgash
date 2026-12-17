Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: UI consistency audit + guardrail. Goal: no visual or copy inconsistency anywhere in the app, and keep it that way.
1. Audit every screen (tutor and student sides, web build via Playwright screenshots at phone width) for inconsistencies: button styles/sizes/colors for the same action, different wording for the same action (e.g. the recent "חיפוש בעלי מקצוע" vs "מציאת בעל מקצוע"), spacing, font sizes, corner radii, icon styles, empty states, headers, RTL alignment, toasts/errors.
2. Fix them using the existing theme and shared components (one component per pattern: primary/secondary/light button, empty state, section header). Keep the current look; where two variants exist pick the one used most (for find-pro CTAs the light-purple style the owner chose). Copy rules: no slash gender forms, "בעל מקצוע" on general screens.
3. Guardrail: add an automated check (lint rule or unit test) that fails on raw hex colors / ad-hoc button styles outside the theme and shared components, and a single copy dictionary check for duplicate action labels. Wire it into pr-checks.
Do not change flows or features. Tests + pr-checks green, merge, confirm deploy. Append to the result a short Hebrew list of what was unified.


---
## Result (2026-12-17 19:40, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 22 min

I'll start from the brief and the current UI patterns, then audit screens and add a guardrail that keeps buttons, colors, and action labels consistent.The shared button, empty state, and section title already exist, but a few screens still restyle the same actions. I'll point those at the shared pieces and add a check that blocks raw colors and duplicate labels.The push was rejected because this token can't change workflow files. The guardrail already runs inside `npm test`, which pr-checks calls, so I'll drop the workflow edit and push that.Shared action labels and button chrome now come from one dictionary and the existing button and section-heading components. A unit check in `npm test` (already run by pr-checks) fails if a raw hex colour, a copied standard button, a second section heading, a slash gender form, or a retired action label shows up again.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/238  
**Merged:** yes (squash). No migration.  
**Tests:** `tsc`, lint, and `npm test` — 688 passed, 0 failed. Playwright `find-pro-button`, `browse`, and `fitness` — 12 passed. pr-checks passed after the rebase onto latest main (run 50115593131).  
**Deploy:** "Deploy to Cloudflare Pages" on main succeeded (run 50116018013).  
**Live search:** 14 approved profiles — 13 demo tutors plus "בדיקה בדיקה". `cleanup:test-users` deleted 0 users.

**אוחד:**
- העתקת קישור — אותו טקסט וכפתור סגול בהיר
- חזרה לעמוד הבית
- נסו שוב
- כותרות מקטע (אודות, שירותים, פרטים, ביקורות ורשימות) ברכיב אחד
- כפתור "הצגת התוצאות" בסינון וכפתור הוואטסאפ בדפדפן משתמשים בעיצוב הכפתור המשותף
