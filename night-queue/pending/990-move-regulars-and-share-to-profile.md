Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
AFTER: 970-remove-share-link-hint, 980-pro-profile-row-top
TASK: Request from Gilad. Move two items from the tutor dashboard (src/app/(tabs)/dashboard.tsx) to the profile tab (src/app/(tabs)/profile.tsx):

1. The link card "הקבועים שלי", which opens /tutor-students.
2. The card "הקישור לפרופיל שלי" (ShareProfileCard), with its URL and the WhatsApp, copy, share and QR actions.

Remove both from the dashboard. Show both on the profile tab, only for a tutor, near "הפרופיל המקצועי שלי". After brief 980 that row is at the top of the profile, above "עדכונים". Place "הקבועים שלי" and then "הקישור לפרופיל שלי" directly under "הפרופיל המקצועי שלי".

"הקבועים שלי" stays a closed row that opens the regulars page on press. "הקישור לפרופיל שלי" keeps the same share actions it has on the dashboard.

Keep the hint removal from brief 970: do not bring back "תלמידים שמקבלים את הקישור יכולים לקבוע שיעור איתך". Keep the status hints that say the link does not work yet.

Do not move updates, weekly summary, Google Calendar, or blocks. Gilad cancelled that idea.

Update tests that open these from the dashboard so they open them from the profile.

Finish with a PR, merge if pr-checks pass, and confirm the Cloudflare Pages deploy.
