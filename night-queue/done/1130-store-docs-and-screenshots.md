AFTER: 1120-product-fixes-batch
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.

# Clean STORE.md and regenerate Google Play screenshots

1. Clean `STORE.md`:
   - Remove all remaining mentions of family accounts (`משפחה`, `families`, `student_profiles`, `family_members`, parent/child profiles).
   - Remove the test account phone numbers (`050-9990040`, `050-9990041`) from `STORE.md`, keeping only the pointer to the private repo `k4vwm25nw7-code/mifgash-private` (`docs/store-review-login.md`).
   - Remove mentions of manual "הוספה ליומן" in `STORE.md` and `docs/store-listing.md` (refer to automatic Google Calendar sync where relevant).
2. Fix Google Play screenshots (`scripts/screenshots.mjs --store` and `store/screenshots/android/*.png`):
   - In store-mode fixtures, use realistic Hebrew pro names WITHOUT `(דמו)` and bios WITHOUT `"פרופיל הדגמה"`.
   - Ensure names on `01-home.png` do not truncate with `...` (keep fixture names concise enough to fit cleanly on the card).
   - Regenerate all 7 screenshots under `store/screenshots/android/` and inspect/verify that there is no `(דמו)`, no `"פרופיל הדגמה"`, no truncated names on home, no `"הוספה ליומן"`, and no family switcher.

Do not upload anything to Google Play, do not start a paid build, and do not make the repo private.


---
## Result (2026-12-19 12:29, lane, claude, attempt 1)
Status: success, engine: claude, turns: 49, cost: $1.7211444, 9 min

eenshots. The change is merged to main as PR #321 after pr-checks passed on the rebased branch, and the deploy run that followed finished successfully.

**`STORE.md`**
- **Family accounts:** removed the "משפחה" section, the `families` / `student_profiles` / `family_members` line, the family wording in the reminder check, and the `/join?token=` link check.
- **Reviewer phones:** `050-9990040` and `050-9990041` are gone; only the pointer to `k4vwm25nw7-code/mifgash-private` (`docs/store-review-login.md`) is left.
- **Calendar:** "והוספה ליומן" is replaced by a line about automatic Google Calendar sync (web version only). `docs/store-listing.md` didn't contain "הוספה ליומן", so there I added a sync bullet and reworded one sentence to describe the sync. The new bullet says "יומן" without "Google" because an existing test bans brand names in the text meant for pasting into the stores.
- **Outside the brief:** fixed outdated lines that said accounts are created by email. They now say the phone is required and email is optional. I also updated `store/listing.md`, which still listed an old set of 5 screenshots.

**Screenshots**
- **Names and bios:** in `--store` mode the script now drops the ` (דמו)` suffix from names and the `פרופיל הדגמה.` opening from bios.
- **Truncation:** removing the suffix wasn't enough. At the Android width, `מאיה אברהם`, `איתי מזרחי` and `דניאל שפירא` were still cut off with "…", so the store screenshots show them as `מאיה רון`, `איתי כץ` and `דניאל בר`.
- **New checks:** the script now stops with an error if a store screenshot shows `(דמו)`, `פרופיל הדגמה`, `מורה לדוגמה`, `הוספה ליומן`, `החלפת פרופיל` or `משפחה`. It also fails if a name on the home screen is cut off; that check is what found the three long names.
- **Result:** I regenerated all 7 images in `store/screenshots/android/` and looked at each one. None has a demo label, a cut-off name, a "הוספה ליומן" button or a family switcher. Four of the files changed; the other three came out the same.

**Tests**
- One unit test (`tests/unit/storeReview.test.ts`) required the two phone numbers to appear in `STORE.md`. It now checks the opposite: no phones, and the pointer to the private repo is there.
- Typecheck, lint, unit tests (766 pass) and the secret scan all pass.
- I didn't run `test:rls`, the native prebuild/export or expo-doctor, because no app code, migrations or permissions changed.

Nothing was uploaded to Google Play, no paid build was started, and the repo is still public.
