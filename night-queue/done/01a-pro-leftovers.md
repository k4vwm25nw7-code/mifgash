Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.

# Pro screens leftovers (3 small fixes, one PR)

1. Onboarding wizard final screen: remove the two cards "היומן והשעות" and "עריכת הפרופיל". Keep the rest of the screen working (primary CTA to finish). No dead code left behind.
2. Generic wording: replace teacher-only copy for pros with gender-neutral, profession-neutral Hebrew (pros can be tutors, trainers, music teachers). E.g. "עדיין אין לך פרופיל מורה." -> "עדיין אין לך פרופיל מקצועי.", "פרופיל המורה שלי" -> "הפרופיל המקצועי שלי". Grep the whole app (and emails in supabase/functions) for "מורה" in pro-facing UI copy and fix where it addresses the pro. Student-facing search copy may stay. No slash gender forms. If you change email copy, redeploy that function after merge.
3. Availability screen, mobile width (375px): the collapsed "booking rules" card summary line is truncated with "…". Make the full summary visible (wrap to 2 lines or shorten the summary text), without breaking the other cards.

Done: typecheck, lint, unit tests green; add/adjust a test where logic changes; Playwright check at 375px for item 3; merge when green.


---
## Result (2026-12-16 12:36)
Status: success, engine: $e, turns: 29, cost: $0.9644778, 10 min

All three fixes are merged and live: **https://github.com/k4vwm25nw7-code/mifgash/pull/172**

**What changed**
1. **Join wizard final screen:** I removed the "היומן והשעות" and "עריכת הפרופיל" cards and their unused import. The screen had no finish button before, so I added one, **סיום**, which goes to the dashboard. The share link and QR code still work.
2. **Neutral wording for pros:**
   - The two empty screens now say "עדיין אין לך פרופיל מקצועי."
   - The tab label and the profile title now say "הפרופיל המקצועי שלי".
   - The approval banner and the account-deletion text for pros now say "פרופיל מקצועי".
   - Copy aimed at students and admins is unchanged. No email addressed to pros used "מורה", so I didn't change any email copy and no function needed redeploying.
3. **Availability screen at 375px:** collapsed card summaries now wrap to two lines instead of being cut off with "…". This applies to all the collapsible cards, but the others still fit.

**Results**
- **Merged:** yes, squash-merged. The PR had no CI checks configured, so merging relied on the local results below.
- **Migration:** none.
- **Tests:**
  - Typecheck passes.
  - Lint has 0 errors and 1 warning that was already there in `(tabs)/index.tsx`.
  - Unit tests: 545/545 pass.
  - Playwright (tutor-edit, fitness, booking, tabs, one worker): 19/19 pass.
  - I added a 375px Playwright check for the summary, and it fails when the fix is reverted. I also added checks that the wizard's final screen has no cards and that **סיום** goes to the dashboard.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded, and the live site returns 200.
- **Live search:** 14 listed, the 13 demo tutors plus "בדיקה בדיקה" (502eec57…) and nothing else. Test-user cleanup found nothing to delete.

**Still open**
- I didn't run the RLS tests, since there was no migration.
