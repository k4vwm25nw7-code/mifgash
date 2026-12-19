# Update Google Play screenshots: Hadar Alon yoga + math teacher profile
PARALLEL LANE NOTE: This brief runs in parallel with other lanes. Before merging: rebase on latest origin/main; renumber any new migration to the next free number in supabase/migrations on latest main; pr-checks.yml must pass on the branch after the rebase. Tests clean up their own test users (use a unique email prefix for this brief); never touch tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Merge only if green and migrations are purely additive; changes to existing RLS/auth/permissions stay open PRs.

Update `scripts/screenshots.mjs --store` fixtures and regenerate the Android phone screenshots under `store/screenshots/android/`:

1. Change Hadar Alon ("הדר אלון") in the store-mode fixtures from music (שירה · כינור) to a yoga instructor (יוגה, sport domain, appropriate short bio without "פרופיל הדגמה" or "(דמו)"), so `01-home.png` shows Hadar Alon as a yoga instructor.
2. Make `03-pro-profile.png` (and `04-booking.png` if it opens from the same profile) show a math teacher's profile page (e.g., "נועה כהן" — מורה למתמטיקה, with math subjects/levels, clean realistic Hebrew bio, phone/email/WhatsApp buttons, and booking CTA) instead of a music teacher.
3. Keep all names concise without "(דמו)" or truncation on `01-home.png`, and do NOT overwrite `store/screenshots/feature-graphic.png` (it was already updated and approved separately).

Regenerate `store/screenshots/android/*.png`, verify the updated PNGs, commit on a branch, open a PR, wait for `pr-checks.yml` to pass, and squash-merge to `main`.


---
## Result (2026-12-19 14:46, lane, claude, attempt 1)
Status: success, engine: claude, turns: 40, cost: $1.308956, 9 min

I've updated the Google Play screenshots: the home screen now shows Hadar Alon as a yoga instructor, and the profile and booking screenshots show a math teacher, Noa Cohen. The independent checks passed, PR #323 is squash-merged to `main`, and the deploy run finished green.

**What changed in `scripts/screenshots.mjs --store`** (local screenshot data only; no app or database changes):
- **Hadar Alon:** subject יוגה, levels מתחילים and מתקדמים, and a short yoga bio. She has no photo now, so her card shows her initials ("הא"); her photo went to Noa.
- **Noa Cohen:** subject מתמטיקה, levels חטיבת ביניים and בגרויות, a realistic bio, and phone, email and WhatsApp buttons. She is the first card on home and is the profile that `03-pro-profile.png` and `04-booking.png` open.
- **Card order:** the home list sorts by "מומלצים", so to put Hadar on screen I placed her last in the list order, which makes her the second card. Moving her to the top of the list did not work.
- **Script checks:** the script now fails if הדר אלון and יוגה are missing from the home page, or if מתמטיקה and וואטסאפ are missing from the profile.

**Screenshots:** I regenerated `store/screenshots/android/*.png` and looked at each changed one. Only 01, 03 and 04 changed; 02 and 05–07 came out identical to the previous files. On `01-home.png` the visible names (נועה כהן, הדר אלון, יואב לוי) are short, complete and without "(דמו)". `feature-graphic.png` was not touched.

On the branch, typecheck, lint, unit tests (766 passed) and the secret scan all passed. I didn't run the rest of the full checklist (`test:rls`, `expo-doctor`, native prebuild and exports), because only the screenshot script and PNGs changed.

The iOS 6.7" set was generated in the same run, but I didn't commit it because the brief only covers the Android screenshots.
