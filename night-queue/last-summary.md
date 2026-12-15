# Night queue 2026-12-15 17:47 (Asia/Jerusalem)

## 8-gender-in-emails (6 min, success, cursor)
Status: success, engine: $e, turns: n/a, cost: n/a, 6 min

I'll start from the project rules and the phase 2 notes, then add gender to the new-tutor notice emails only when it's set.The new-tutor emails list name, subjects, and price, and leave gender out. I’ll add a failing unit test for the “מגדר” line, then wire it into both builders.The failing tests match the missing gender line. The HTML check for any slash would also reject the profile URL, so I’ll narrow that to slash gender forms and then add the line.New-tutor alert emails and the admin new-tutor notice now include **מגדר: אישה** or **מגדר: גבר** in the plain-text and HTML bodies when `tutors.gender` is `women` or `men`. The line is left out when gender is null or any other value, and the subject is unchanged. `send-tutor-notices` selects `gender` for both of those mails.

**PR:** https://github.com/k4vwm25nw7-code/mifgash/pull/157 — **merged yes** (squash). No migration, and the change does not touch RLS, auth, or permissions. There were no PR checks; local typecheck, lint, and unit tests were the gate.

**Migration applied:** no.

**Tests:** `tsc` pass, `expo lint` pass, `npm test` **493 pass / 0 fail**. No Playwright spec covers these emails. No RLS run (no migration).

**Deploy:** [Deploy to Cloudflare Pages](https://github.com/k4vwm25nw7-code/mifgash/actions/runs/49581334464) on `09799f1` **succeeded**. `send-tutor-notices` redeployed (version 30, ACTIVE, `verify_jwt` still off).

**Live search:** 14 approved profiles — 13 demo tutors plus **בדיקה בדיקה** (`502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa`). `cleanup:test-users` deleted 0 users.

**Open:** nothing.New-tutor notice emails now include **מגדר: אישה** or **מגדר: גבר** when the pro’s gender is set, and leave that line out when it is not.

Pull request https://github.com/k4vwm25nw7-code/mifgash/pull/157 is squash-merged. There was no migration. Typecheck, lint, and unit tests passed (493). The Cloudflare Pages deploy on `09799f1` succeeded, and `send-tutor-notices` is live (version 30). Public search still shows the 13 demo tutors plus **בדיקה בדיקה**.

Queue empty.
