# Night queue 2026-12-15 09:11 (Asia/Jerusalem)

## 0b-weekend-hours (63 min, success)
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

## 0c-free-price (58 min, success)
Status: success, turns: 2, cost: $1.9639436000000001, 58 min

23`). No edge function checks prices.

**What changed:**
- **Migration `0057_free_price.sql`:** both checks now allow 0 and still reject negatives. The trigger that keeps a pro's "החל מ-" price up to date now uses the lowest price above 0, or 0 if every service is free. Before applying it, I ran it on live inside a transaction that was rolled back: no existing rows would change.
- **New helpers in `domain.ts`:**
  - `parsePrice` accepts whole shekels from 0 up and rejects negatives, decimals and text.
  - `formatPrice` turns 0 into "חינם".
  - `startingPrice` gives the "החל מ-" price the same way the database does.
- **Display:** a 0 price shows as "חינם" on the search card, the tutor profile (header, booking button, services list, booking choices), the booking page, the services editor list and the wizard preview. When all of a pro's services are free, the search card shows just "חינם", without "החל מ-" or "לשיעור".

**Tests:**
- **Unit:** 455/455 pass. The new `tests/unit/price.test.ts` failed before the fix.
- **RLS (live):** 203/203 pass. A new case checks that 0 is accepted, -5 is rejected, and the starting price is the lowest paid price, or 0 when all are free.
- **Playwright:** browse, tutor-edit and booking passed 18/18 before merging. The fitness wizard test, which now sets "שיחת היכרות" to 0, passed 2/2 after the migration was applied.
- Typecheck, lint, expo-doctor and the secret checks are clean. I skipped the native prebuild and native export steps because the change is JS and SQL only.

**Shipping:**
- **PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/150, squash-merged. The repo has no CI checks on PRs, so my local runs were the gate. I counted the migration as allowed to merge: it relaxes the two checks and changes how the price trigger computes the starting price. It touches no RLS, grants or auth, and deletes no data.
- **Migration:** applied with `db:apply` and recorded; a second run applied nothing.
- **Deploy:** "Deploy to Cloudflare Pages" on main succeeded.
- **Live search:** shows the 13 demo tutors plus "בדיקה בדיקה" and nothing else.
- **Test-user cleanup:** removed 138 test users.

**Open items:**
- The migration is numbered 0057 because 0056 (`tutor_gender`, from the still-open PR #146) is already applied on live but isn't on main yet.
- The new-tutor emails (admin notice and alert) still say "החל מ-₪0" for a pro whose services are all free. Fixing that means redeploying the `send-tutor-notices` function, so I left it out.

## 0d-free-bio-services (0 min, success)
Status: success, turns: 15, cost: $0.7163332, 0 min

You've hit your weekly limit · resets 3am (UTC)

## 2-packages (0 min, success)
Status: success, turns: 1, cost: $0, 0 min

You've hit your weekly limit · resets 3am (UTC)

## 3-share-badge (0 min, success)
Status: success, turns: 1, cost: $0, 0 min

You've hit your weekly limit · resets 3am (UTC)

## 4-tests (0 min, success)
Status: success, turns: 1, cost: $0, 0 min

You've hit your weekly limit · resets 3am (UTC)

## 5-pro-ops-research (0 min, success)
Status: success, turns: 1, cost: $0, 0 min

You've hit your weekly limit · resets 3am (UTC)
