Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
MODEL: sonnet

TASK: Copy fix from Gilad. On the contact form screen (יצירת קשר), the topic chip "מורה" must read "בעל מקצוע". Then grep all user-facing Hebrew copy on generic screens (contact, home, search, auth, settings, emails, notices, store/listing.md) for remaining "מורה"/"מורים"/"המורה" that refer to pros in general and switch them to profession-neutral wording ("בעל מקצוע"/"בעלי מקצוע" or the existing per-category word helper), without slash gender forms. Leave places where the category is explicitly tutoring. Update tests that assert the old strings. Merge when green. Final message: list of changed strings.


---
## Result (2026-12-17 08:07, lane, claude, attempt 1)
Status: success, engine: claude, turns: 37, cost: $0.5481227, 12 min

 specs locally or the RLS tests. I updated the e2e specs for the new strings, and they only ran in the pr-checks run, which passed on the final rebase. I applied no migration, since there is none. I ran `npm run cleanup:test-users`, and it found nothing to delete.

`tsc` is clean and `npm test` passes 609 with 0 failing. `expo lint` has no errors and one warning about the `setQuery` hook dependency in `src/app/(tabs)/index.tsx`, which this change didn't touch.

**Changed strings** (`מורה`/`מורים` → `בעל מקצוע`/`בעלי מקצוע`):
- **Contact form:** the topic chip `מורה` now reads `בעל מקצוע`, in `src/lib/contact.ts` and the edge-function copy of it.
- **Navigation and search:**
  - `חיפוש מורים` → `חיפוש בעלי מקצוע` (tab bar, search pill, back-to-browse link, not-found button, favorites and alerts empty states).
  - `מציאת מורה` → `מציאת בעל מקצוע` (login, my lessons).
  - `בוחרים מורה` → `בוחרים בעל מקצוע`.
  - Filter sheet: `הצגת מורה אחד` → `הצגת בעל מקצוע אחד`, `הצגת N מורים` → `הצגת N בעלי מקצוע`, `אין מורים מתאימים` → `אין בעלי מקצוע מתאימים`.
  - Locality filter hint and label: `בעלי מקצוע שמגיעים אליך…`.
  - Loading and load-error text: `טוענים בעלי מקצוע`, `לא הצלחנו לטעון את רשימת בעלי המקצוע`.
- **Favorites and alerts:**
  - `המורים ששמרת` → `בעלי המקצוע ששמרת`.
  - `שמירת/שמרת מורים` → `שמירת/שמרת בעלי מקצוע`.
  - `בכרטיס של מורה` → `בכרטיס של בעל מקצוע`.
  - `התראות/התראה על מורים חדשים` → `…על בעלי מקצוע חדשים` (profile, unsubscribe screen, filter sheet).
  - `ALERT_SAVED_MESSAGE` now says `פרופיל בעל מקצוע חדש`.
- **Family:** `והמורים של השיעורים` → `ובעלי המקצוע של השיעורים`.
- **Emails** (`notices.ts`, `adminNotice.ts`):
  - Subjects and bodies: `פרופיל מורה חדש` → `פרופיל בעל מקצוע חדש`.
  - Links: `פרופיל המורה:` / `לפרופיל המורה` → `פרופיל בעל המקצוע:` / `לפרופיל בעל המקצוע`.
  - The `המורה` fallback label → `בעל המקצוע`.
  - `החשבון של המורה נמחק` → `החשבון של בעל המקצוע נמחק`.
  - `לחפש מורה אחר` → `לחפש בעל מקצוע אחר`.
  - `בתיאום עם המורה` → `בתיאום עם בעל המקצוע`.

I updated the unit and e2e tests that asserted the old strings.

**Left unchanged** (explicitly about tutoring or not generic): site title and SEO meta (`מורים פרטיים`), terms and privacy pages, `store/listing.md`, `delete-account.tsx`, the per-category `terms` words from `domain.ts` (`נמצאו N מורים`) and `whatsapp.ts`. `whatsapp.ts` already had neutral copy from #203. If you want the store listing neutral too, say so.

PR: https://github.com/k4vwm25nw7-code/mifgash/pull/202
