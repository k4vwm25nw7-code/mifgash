Common rules: read AGENTS.md first. Phase 2 spec is in /workspace/apps/mifgash-proposals/recurring-proposal.md (read the phase 2 parts and the TutorFilters/migration notes). Copy rules: Hebrew UI, no slash gender forms (e.g. never "מורה/ה"), never require a payment method (payment is directly between pro and client), no vendor names on privacy/terms pages. Engineering: small focused change, no new dependencies, no unused code. Tests: write tests for new logic; run npx tsc --noEmit, npx expo lint, npm test, the relevant Playwright specs (--workers=1, E2E_PORT=8081; WebKit needs GIO_EXTRA_MODULES=/workspace/webkit-libs/gio) and the RLS/DB tests for any migration. Then self-review the full diff in a fresh pass (bugs, security, RLS, data correctness) and fix blocking issues. Ship: branch from latest origin/main, commit with git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com", push, open PR with gh. MERGE RULE: squash-merge only if all checks pass AND any migration is purely additive (new nullable columns/tables with RLS matching existing patterns, no changes to existing RLS policies, auth, permissions, and no data deletion). Apply migrations to live only at merge and record them in schema_migrations as db:apply does; confirm "Deploy to Cloudflare Pages" on main succeeds; live public search must show the 13 demo tutors plus Gilad's real approved profile "בדיקה בדיקה" (tutor id 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa, never modify or delete it) and nothing else; run npm run cleanup:test-users. If the change touches existing RLS/auth/permissions or deletes data, leave the PR open and explain why. Never print secrets; never force-push main. Report (short): what changed, PR URL, merged yes/no (+why if not), migration applied yes/no, test pass/fail counts, deploy status, anything open.
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.
ENGINE: claude
TASK: Fix all student-side UX findings from night-queue/reports/ux-student.md (read it in full first). Owner approved fixing everything except the expected low count of non-demo tutors before launch.
Specifically fix:
1. "WhatsApp updates" card: must never overlap the bottom tab bar, must not pop up during onboarding/name/wizard screens, and tapping "לא עכשיו" must actually dismiss and persist dismissal.
2. Search filters: include "תיכון" in education levels, ensure the "מתמטיקה" chip doesn't clip/truncate, and fix RTL/bidi order for "תל אביב - יפו" (and similar hyphenated cities).
3. Result card: show the matched/filtered subject first in the subject line; keep "החל מ-" together with the price amount (no awkward line break/separation).
4. Family screen: fix the duplicate "השם שלי" / "שם התלמיד" confusion and make active buttons look clearly enabled (not disabled/washed out).
5. Student profile screen: display the user's entered name clearly.
6. Demo profiles & bookable demo/test profile: remove call/email contact links from demo profiles (or clearly non-actionable); fix empty placeholder lines in "about" ("מאמנים כבר ___ שנים"), remove duplicate service name, and fix profession-neutral copy ("נשלחת לבעל המקצוע לאישור" instead of "למורה" on a coach profile). Never touch real user data or delete "בדיקה בדיקה" (502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa).
7. New-tutor alert prompt: handle the demo-only search results case sensibly (don't pretend there are real tutors if only demo tutors matched, or phrase it clearly).
Keep shared components/theme rules (must pass the UI consistency check). Add/update tests, pass pr-checks.yml, merge, apply any additive migration at merge, confirm Pages deploy. Result: short Hebrew summary of what changed.


---
## Result (2026-12-17 22:39, lane, cursor, attempt 1)
Status: success, engine: cursor, turns: n/a, cost: n/a, 35 min

I'll start by reading the student UX report and the phase 2 notes, then fix each approved finding.The report lists ten friction points. I’ll skip the expected shortage of real tutors and fix the rest in the UI, filters, and demo copy.The report’s low tutor count stays as-is. I’ll fix the WhatsApp card, filters, result cards, family and profile screens, demo contact, and the alert wording.The student walk now matches what people see on the phone. Merged and live.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/243  
**Merged:** yes (squash, `8beb282`)  
**Migration:** yes — `0080_high_school_level` applied and recorded; a second `db:apply` applied nothing. It only adds **תיכון** to the level checks. No RLS, auth, permission, or data change.  
**Deploy:** success — [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/50151989287) on main.  
**Search:** 14 approved profiles visible to anonymous search: the 13 demo tutors plus **בדיקה בדיקה** (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). That profile was not modified.  
**Cleanup:** `npm run cleanup:test-users` deleted 0 users.

**Tests:** `tsc` and `expo lint` passed. Unit tests **703 pass, 0 fail**. Playwright (Chrome, workers=1) passed for browse, family, search price, WhatsApp consent, and tutor alerts after two locator fixes. `pr-checks.yml` passed on the branch after the last rebase onto main.

What changed:
- The WhatsApp card sits above the tab bar, stays off the name and join screens, and **לא עכשיו** closes it and saves the dismissal.
- Search includes **תיכון**, subject chips no longer clip, and hyphenated cities such as תל אביב - יפו keep their order.
- Result cards lead with the filtered subject, and **החל מ-** stays on the same line as the price.
- A person booking for themselves has one name on the family screen; buttons look enabled; the profile shows that name.
- Demo profiles have no call or email links. Empty “about” placeholders are hidden, duplicate service names are distinguished in the UI, and booking copy says the request goes **לבעל המקצוע**.
- A search that only matches demo profiles says so, and still offers an alert for a real pro.

**עברית:** כרטיס הוואטסאפ לא מכסה את הסרגל ולא קופץ בהרשמה, ו״לא עכשיו״ נשמר. בחיפוש יש תיכון, השבבים לא נחתכים, והמחיר והעיר נקראים בסדר הנכון. במסך המשפחה יש שם אחד, בפרופיל רואים את השם, ופרופילי דמו בלי קישורי התקשרות ועם ניסוח לבעל המקצוע.
