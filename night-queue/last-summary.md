# Night queue 2026-12-15 21:52 (Asia/Jerusalem)

## 00a-merge-158 (47 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 47 min

I'll start by reading the phase 2 spec and the current state of PR #158, then merge main and renumber the alert-modes migration so it doesn't clash with 0061/0062.The merge stopped on two test conflicts. I'll keep both sides, point the alert-modes checks at migration 0063, and confirm the merged search code still matches the spec.Search can combine session locations, and that change is on main.

The location control (הכול / אונליין / פרונטלי / אצל המורה or אצל המאמן) is multi-select. A tutor matches if they offer any selected location. `?mode=online` still works, and `?mode=online,at_home` does too. A saved alert with one location stays in `mode`. Several locations go in a new nullable `modes` array, matched as OR. Migration `0063_alert_modes.sql` is the renumbered copy of #158's file, so it does not replace lesson marks (`0061`) or the punch card (`0062`).

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/158  
**Merged:** yes (squash, `26026ed`)  
**Migration applied:** yes — `0063 alert_modes` is in `schema_migrations`, alongside `0061 lesson_marks` and `0062 student_punch`. A second `db:apply` applied nothing.  
**Tests:** `tsc` pass. Lint pass (0 errors). Unit tests 528 passed, 0 failed. Playwright `browse`, `fitness`, and `tutor-alerts` 15 passed, 0 failed (system Chrome, `--workers=1`). RLS 219 passed, 0 failed, including alert modes.  
**Deploy:** "Deploy to Cloudflare Pages" on main succeeded — https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49640234288  
**Live search:** 14 approved profiles: the 13 demo tutors and "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `?mode=online` still filters. Saved-alert create, list, and delete passed in Playwright.  
**Cleanup:** `npm run cleanup:test-users` deleted 0 users.  
**Open:** nothing.The web export, the live database tests (219 passed), and the Playwright specs (15 passed) all finished successfully. PR #158 is squash-merged, migration 0063 is on the live database, and the Cloudflare deploy succeeded.

## 00b-hero-balance (23 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 23 min

I'll start from the hero layout and the tests that lock its proportions, then adjust the title and illustration so they stay balanced on phone widths.The handshake is filling the leftover width, so on a wider phone it towers over the title. I'll enlarge the headline and cap the art at about 1.4 line-heights, keeping the three side gaps equal.The 430px width is the one where the height cap kicks in, and the side gaps are off by about 13px. I'll measure the row and correct how the leftover space is shared.The home hero title is larger and the handshake is smaller, with the same equal side gaps.

**What changed.** "קל לקבוע" is 52px on phones (web clamp 52–60px, line height 62–72) and stays on one line at 375pt. The illustration still fills the width between those equal gaps, and stops at about 1.4 headline lines (aspect ratio kept, centered on the title). On a 430pt phone the margins open instead of the drawing growing. The collapse scale is unchanged.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/164  
**Merged:** yes (squash; no migration, no failing checks)  
**Migration:** no  
**Tests:** `tsc` and lint passed. Unit tests 529 passed, 0 failed. Playwright hero spec 3/3 on Chrome and 3/3 on WebKit (375, 393, 430). No RLS run.  
**Deploy:** success — [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49645861632) on main (`1e6c491`). Live headline is 52px.  
**Live search:** 14 approved profiles — 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted 0 users.  
**Open:** nothing.The home hero change is on main and live. [PR #164](https://github.com/k4vwm25nw7-code/mifgash/pull/164) was squash-merged, and the Cloudflare deploy succeeded.

The headline "קל לקבוע" is 52px on phones, and the handshake stays about 1.4 lines tall with equal side gaps. Public search shows the 13 demo tutors plus "בדיקה בדיקה".
