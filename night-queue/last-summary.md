# Night queue 2026-12-15 18:25 (Asia/Jerusalem)

## 9-where-multiselect (22 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 22 min

I'll start from the phase 2 spec and the current session-location filter so the multi-select change stays compatible with search, URLs, and saved alerts.The location control is a single choice today, and saved alerts store one mode. I’ll make the control multi-select, match any chosen mode, and keep old single-value alerts working.The session-location control in the search sheet is now multi-select. "הכול" clears every specific choice, and turning off the last specific choice returns to "הכול". A tutor matches if they offer any selected location. The collapsed summary reads like "אונליין, אצל המאמן". `?mode=online` still works, and `?mode=online,at_home` does too. Saved alerts keep the old single `mode` value. Several locations are stored in a new `modes` list and matched with OR.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/158

**Merged:** no. `0061_alert_modes.sql` is not purely additive: it loosens the existing "at least one filter" check and replaces `tutor_alert_matches`. It does not change RLS policies, auth, or permissions, and it deletes no rows. The migration was not applied.

**Tests:** `tsc` and `expo lint` passed. Unit tests: 499 passed, 0 failed. Playwright `browse.spec.mjs` and `fitness.spec.mjs`: 10 passed, 0 failed. RLS tests were not run, because they need `0061` on the live database.

**Deploy:** not run. A merge to `main` did not happen, so the Cloudflare Pages workflow was not started.

**Live search:** unchanged. 13 demo tutors plus "בדיקה בדיקה" (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted 0 users.The web export finished successfully and was what the Playwright run used. Those browse and fitness checks passed (10), and the pull request is still open at https://github.com/k4vwm25nw7-code/mifgash/pull/158.
