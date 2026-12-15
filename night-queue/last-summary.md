# Night queue 2026-12-15 13:00 (Asia/Jerusalem)

## 0d-free-bio-services (45 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 45 min

I'll start from the phase 2 spec and the join-wizard bio and services code so the free-form bio and custom durations stay consistent with how lessons are stored and booked.The bio is filled from category templates, and lesson length is still limited to a fixed list. I'll make the bio free-form and allow a custom service duration on every category.The join wizard no longer prefills "כמה מילים עליך", and every category can add a custom service whose duration is what the calendar actually books.

**What changed**
- "כמה מילים עליך" starts empty, with the placeholder "ספרו בקצרה על הניסיון שלכם ועל הדרך שבה אתם עובדים". The category bio drafts are gone. Service and hours templates are unchanged.
- The services step and the pro's services editor both offer "הוספת סוג אימון" for sport and "הוספת סוג שיעור" otherwise: a required name (up to 40 characters), a duration of 10–300 minutes in steps of 5 (chips 30/45/60/90/120), and a price in ₪ of 0 or more. Presets stay removable and editable.
- Migration `0058_custom_lesson_minutes` relaxes `lesson_types.minutes` to that range. A 125-minute service blocks 125 minutes and only offers start times that fit the availability window.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/151 — merged (squash). The migration only widens a check constraint: no RLS, auth, or permission changes, and no data deletion.

**Migration:** applied and recorded as `0058` / `custom_lesson_minutes`. A second `db:apply` applied nothing.

**Tests:** `tsc` and `expo lint` passed. Unit tests 462/462. Playwright (fitness wizard and services editor, `--workers=1`) 10/10. RLS 204/204.

**Deploy:** "Deploy to Cloudflare Pages" on main succeeded (run 49531811926).

**Live search:** 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`), and nothing else. `cleanup:test-users` deleted 0 users (the suites had already removed theirs).The join-wizard change is on main and live.

The bio field starts empty, and every category can add a custom service with its own duration. Pull request: https://github.com/k4vwm25nw7-code/mifgash/pull/151. Typecheck, lint, unit tests (462), Playwright (10), and RLS (204) passed. The Cloudflare Pages deploy succeeded, and public search shows the 13 demo tutors plus "בדיקה בדיקה".

## 2-packages (53 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 53 min

I'll start from the phase 2 spec and the current lesson-type editor so the package fields stay display-only and match existing booking rules.The spec adds two optional columns on `lesson_types` and treats the card as display-only. Next I’ll match the existing grants, editor, and profile so the new fields follow that pattern.Packages stay optional display text: two nullable columns, the same per-session price, and a note that payment stays between the client and the pro.The package check treated a missing price as allowed, because a SQL `CHECK` passes when the expression is null. I’m replacing that constraint so a card needs both numbers.Pros can now put an optional punch card on a service. It is display-only text, and the booked price is unchanged.

A service can store a session count and a card price, for example "כרטיסייה של 10 ב-₪1,600". The join wizard and the services editor accept a pair of positive integers, or leave both empty. The service row and the tutor profile show that line, plus the note that payment stays directly between the client and the pro. Search prices and bookings still use the per-session price.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/152  
**Merged:** yes (squash). The change adds nullable columns and column grants, and does not change existing RLS policies, auth, or permissions.

**Migration:** yes. `0059_lesson_packages` and `0060_lesson_packages_check` are in `schema_migrations`. The second tightens the check so a half-filled card is rejected. A SQL `CHECK` allows null, and the first version did.

**Tests:** `tsc` and lint passed. Unit tests 466 passed. The full RLS suite was 204 passed and 1 failed. After the check fix, the punch-card RLS test passed. Playwright `fitness.spec.mjs` (`--workers=1`, `E2E_PORT=8081`) 2 passed.

**Deploy:** "Deploy to Cloudflare Pages" on main succeeded (run 49541348305). Public search shows 14 tutors: the 13 demo tutors and Gilad's profile "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted 0 users.The full RLS suite failed once, on the punch-card check: a half-filled card was allowed because a SQL `CHECK` treats null as success. That constraint was tightened in `0060_lesson_packages_check`, and the punch-card test then passed. The change is already merged and deployed.

## 3-share-badge (15 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 15 min

I'll start from the phase 2 spec and the existing share and week-availability code so the booking-link button and "פנוי השבוע" badge match the current patterns.The spec wants a share button on the client card and a week-availability badge on search cards. I'll look at how sharing and the week filter already work.The client card and week filter are already in place. I'll add a share button that reuses the existing share helper, and a search-card badge driven by the same week-availability call.The week check was holding up the whole search list. I'll let the cards render first and attach the badge when that one shared result comes back.The pro can share a booking link from a client card, and search cards show who is free this week.

**What changed.** On the client card (`התלמידים שלי`), **שליחת קישור** opens the share sheet with the short booking link (`/t?id=`) and the line "שלום! אפשר לראות את הדף שלי ולקבוע מפגש". On the web, `navigator.share` is used, and the same text plus the link is copied if there is no share sheet. Search cards show a **פנוי השבוע** badge when `tutors_available_week` includes that pro. That is one call for the whole page, the same call the week filter already uses, and the list still appears if the call fails while the filter is off.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/153  
**Merged:** yes (squash). No migration, and the PR had no status checks.  
**Migration applied:** no  
**Tests:** `tsc` and `expo lint` passed. `npm test`: 472 passed, 0 failed. Playwright (`--workers=1`, `E2E_PORT=8081`): browse, fitness, and tutor-students, 9 passed, 0 failed. No RLS run, because there is no migration.  
**Deploy:** success — [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49544254713) on main.  
**Live search:** 14 approved profiles: the 13 demo tutors plus גילעד "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted 0 users.The share-link button and the "פנוי השבוע" badge are on main. Playwright passed (9, then the search specs again after the list was unblocked), and the Cloudflare Pages deploy finished successfully. The live search shows the 13 demo tutors and "בדיקה בדיקה" only.

## 4-tests (38 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 38 min

I'll start from the repo rules and the phase 2 spec, then run the full suite and harden only the tests that fail or lack coverage.Coverage is thin on share fallbacks, sports-subject quoting, shared fitness levels, and punch-card bounds. I’ll lock those in with tests, then run the full suite.The suite’s three failures were a stale filter label and a favorites load race. Those are fixed and re-ran clean. I’ll commit and open the PR.Test hardening is on main. No product code and no migration.

**What changed.** Unit tests now cover fitness subject and level filters (shared levels, sports names with a slash or an apostrophe), punch-card bounds, the “free this week” chip staying out of saved alerts, and share-link fallbacks. End-to-end fixes: the filter sheet’s subject section is `מקצוע או תחום` (`tests/e2e/bagrut-units.spec.mjs:56`, `tests/e2e/tutor-alerts.spec.mjs:15`), the tutor-profile heart waits for a successful favorites load before saving (`tests/e2e/favorites.spec.mjs:73`), and the client-card share button covers copy and failure.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/154  
**Merged:** yes (squash). No migration, and the PR had no failing checks.

**Migration applied:** no.

**Tests**
- `tsc` and `expo lint`: pass
- `npm test`: 480 passed, 0 failed
- Playwright `--workers=1`: 82 tests. First full run: 69 passed, 3 failed, 10 skipped behind those failures. After the fixes, those files re-ran: 15 passed
- `npm run test:rls`: 205 passed, 0 failed

**Deploy:** “Deploy to Cloudflare Pages” on main succeeded (run 49551667012).

**Live search:** 14 approved listable tutors: the 13 demo profiles plus Gilad `בדיקה בדיקה` (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `npm run cleanup:test-users` deleted 0 users.

**Open:** the gender filter is still only on PR #146, so it is not covered here.The full Playwright run failed on three specs (a stale filter label and a favorites load race). Those files were fixed and re-ran clean: 15 passed. The RLS suite passed (205), and the Cloudflare Pages deploy on main finished successfully.

## 5-pro-ops-research (4 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 4 min

I'll research how pros manage schedule and money in the app today, then write a Hebrew proposal and ship it as a docs-only PR. First I'm reading the phase 2 spec and the current pro screens.The schedule tools are already in place; the gap is the end-of-month envelope: who came, who paid, and what is left on the card. I’m writing that up as the proposal.ההצעה נשמרה ב-`docs/proposals/pro-ops-proposal.md` ומוזגה: https://github.com/k4vwm25nw7-code/mifgash/pull/155

השלב הראשון:

1. מעטפת החודש: הזמנות ושיעורים קבועים, שקלים, ומה שעדיין לא סומן.
2. סימון בסוף השיעור: התקיים, לא הגיע או בוטל, וליד זה Bit, PayBox, מזומן או "לא סומן".
3. כרטיסייה על כרטיס התלמיד, עם פלוס ומינוס, בלי הורדה אוטומטית.
4. טיוטת וואטסאפ למחר, להעברה ולביטול. נפתחת מוכנה, ולא נשלחת לבד.
5. בלי סליקה ובלי חשבוניות. התשלום נשאר ישירות בין בעל המקצוע ללקוח.

מוזג: כן (מסמך בלבד, בלי בדיקות חובה). מיגרציה: לא. בדיקות: לא רלוונטי. פריסה: לא נדרשה.

## 6-gender-finish (114 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 114 min

I'll finish PR #146 on `night/1-gender`: read the gender-filter spec, sync the branch with main, then close any gaps before checks and merge.The spec adds optional `tutors.gender` and a fitness (and care) search filter. I'll check out `night/1-gender`, merge main, and compare the PR to that.The gender filter is already in the branch. I resolved the merge with main and I’m running typecheck, lint, and unit tests.RLS is green (207 passed). The gender migration only adds a nullable column and matching grants, so I’ll squash-merge PR #146 and then apply it.Optional `tutors.gender` (`null`, `women`, or `men`) is live, with a fitness-only search filter and an optional profile field.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/146  
**Merged:** yes (squash). Migration `0056_tutor_gender` is additive: a nullable column, a check, and column grants like the other public profile columns.  
**Migration applied:** yes. It was already recorded as `0056 tutor_gender`. `db:apply` after the merge reported the database up to date.

Fitness pros can set מגדר (לא חובה): לא לציין / אישה / גבר in the become-pro wizard and on profile edit. The search sheet shows מגדר בעל המקצוע (לא משנה / אישה / גבר) only for ספורט. טיפול והתפתחות is in the spec but is not a category yet, so the filter is not shown there.

**Tests:** `tsc` pass, lint pass, unit 486 pass / 0 fail, Playwright `fitness.spec.mjs` 3 pass / 0 fail. RLS first run 193 pass / 15 fail, all from the management API returning 503 during maintenance. Rerun after 15:00 UTC: 207 pass / 0 fail.  
**Deploy:** success — [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49576240128) on `7a23bba`.  
**Live search:** 13 demo tutors plus בדיקה בדיקה (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`), and no one else. `cleanup:test-users` deleted 0 users.

**Open:** new-tutor email alerts still do not store gender (same as day and week).The gender filter is on main. PR #146 was squash-merged, the Cloudflare Pages deploy of that commit succeeded, and the live search still shows the 13 demo tutors plus בדיקה בדיקה.

The first RLS run failed only because the Supabase management API was in maintenance (15 failures, all HTTP 503). The rerun after that window finished with 207 passed and 0 failed. The fitness Playwright spec passed 3 tests.
