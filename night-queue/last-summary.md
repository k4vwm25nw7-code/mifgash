# Night queue 2026-12-15 17:37 (Asia/Jerusalem)

## 7-free-price-emails (6 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 6 min

I'll start by reading the proposal and the email code that always prints a price, then add a failing test before changing the wording.The builders only receive the lowest price, so a free service collapses to ₪0. I'll trace how that price is chosen before writing the failing test.The price stored on the tutor is already 0 when every service is free, but both email builders still print `החל מ-₪{price}`. I’ll add a failing test for that, then change the wording.The free-price tests fail with `החל מ-₪0 לשיעור`. The mixed case already passes because the stored price is the lowest paid amount. I’ll special-case a zero price in both builders.Unit tests passed (490). I’ll review the diff, then branch from the latest main and open the pull request.New-tutor emails now say **ללא תשלום** when every service is free, and still use the lowest paid price when any service costs money.

**Root cause:** `tutors.price_ils` is already 0 when every service is free, and the lowest price above 0 otherwise (`lesson_types_sync_price`). The mail builders ignored that and always wrote `החל מ-₪${priceIls}` in plain text and HTML: `notices.ts` (was lines 219 and 239) and `adminNotice.ts` (was lines 26 and 45). A failing unit test showed `החל מ-₪0 לשיעור` before the fix.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/156 — **merged yes** (squash). No migration, and the change does not touch RLS, auth, or permissions. There were no PR checks; local typecheck, lint, and unit tests were the gate.

**Migration applied:** no.

**Tests:** `tsc` pass, `expo lint` pass, `npm test` **490 pass / 0 fail**. No Playwright spec covers these emails. No RLS run (no migration).

**Deploy:** [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49579041695) on `58274fb` **succeeded**. `send-tutor-notices` redeployed (version 29, ACTIVE, `verify_jwt` still off).

**Live search:** 14 approved profiles — 13 demo tutors plus **בדיקה בדיקה** (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted 0 users.

**Open:** nothing.The Cloudflare Pages deploy on main finished successfully. The free-price email wording is on main, and `send-tutor-notices` is already redeployed.

Queue empty.
