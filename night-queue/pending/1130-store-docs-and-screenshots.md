AFTER: 1120-product-fixes-batch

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
