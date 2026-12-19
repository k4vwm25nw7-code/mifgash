# Update Google Play screenshots: Hadar Alon yoga + math teacher profile

Update `scripts/screenshots.mjs --store` fixtures and regenerate the Android phone screenshots under `store/screenshots/android/`:

1. Change Hadar Alon ("הדר אלון") in the store-mode fixtures from music (שירה · כינור) to a yoga instructor (יוגה, sport domain, appropriate short bio without "פרופיל הדגמה" or "(דמו)"), so `01-home.png` shows Hadar Alon as a yoga instructor.
2. Make `03-pro-profile.png` (and `04-booking.png` if it opens from the same profile) show a math teacher's profile page (e.g., "נועה כהן" — מורה למתמטיקה, with math subjects/levels, clean realistic Hebrew bio, phone/email/WhatsApp buttons, and booking CTA) instead of a music teacher.
3. Keep all names concise without "(דמו)" or truncation on `01-home.png`, and do NOT overwrite `store/screenshots/feature-graphic.png` (it was already updated and approved separately).

Regenerate `store/screenshots/android/*.png`, verify the updated PNGs, commit on a branch, open a PR, wait for `pr-checks.yml` to pass, and squash-merge to `main`.
