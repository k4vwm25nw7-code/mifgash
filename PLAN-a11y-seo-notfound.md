# PLAN: Hebrew not-found page, a11y fixes, SEO/OG tags (backlog B-2, B-13, B-14, B-6)

## Goal
Unknown URLs show a Hebrew in-app page without a hydration error; segmented controls and avatars are accessible on web; shared links get a proper preview.

## Non-goals
No admin changes, no new dependencies, no per-tutor dynamic OG (static export).

## Acceptance criteria
1. B-2: new `src/app/+not-found.tsx` using ScreenShell: title "הדף לא נמצא", short hint "ייתכן שהקישור שגוי או שהדף הוסר.", and a primary Button "לחיפוש מורים" that goes to '/' (router.replace or dismissTo as other screens do). RTL, design tokens only. Its first client render must equal the static HTML (no window/localStorage in render). Add an E2E case in tests/e2e/legal.spec.mjs (or a small new spec) that opens /mifgash/no-such-page, sees "הדף לא נמצא", and that no pageerror is thrown (attach page.on('pageerror')). If Expo's static export needs anything for +not-found to become 404.html, handle it within scripts already used by build:web (dist/index.html -> 404.html copy today); make 404.html the not-found page if possible, otherwise keep current behaviour and explain.
2. B-13: src/components/Segmented.tsx adds `aria-checked={selected}` on each segment (like Chip.tsx line 13). Keep accessibilityState.
3. B-14: tutor photos expose a text alternative on web: in src/components/Avatar.tsx the photo branch gets `accessibilityLabel={name}` / `role="img"` + `aria-label` on the wrapping View (expo-image does not forward `alt` on web), or mark it decorative when the name is shown next to it. Lighthouse image-alt must pass.
4. B-6: src/app/+html.tsx adds: `<meta name="description" content="מפגש מחברת תלמידים והורים למורים פרטיים בכל הארץ: מחפשים לפי מקצוע, יישוב ומחיר, ושולחים בקשה לשיעור בכמה הקשות.">`, og:type website, og:site_name מפגש, og:title "מפגש – מורים פרטיים", og:description (same as description), og:url https://k4vwm25nw7-code.github.io/mifgash/, og:image https://k4vwm25nw7-code.github.io/mifgash/og-image.png with og:image:width 1200, og:image:height 630, og:image:alt, og:locale he_IL, twitter:card summary_large_image (+ twitter:title/description/image). The image already exists at public/og-image.png (do not regenerate). Use absolute URLs.

## Files
src/app/+not-found.tsx (new), src/components/Segmented.tsx, src/components/Avatar.tsx, src/app/+html.tsx, public/og-image.png (exists), tests/e2e/legal.spec.mjs or tests/e2e/not-found.spec.mjs, package.json build:web script only if needed for 404.html.

## Verify
npx tsc --noEmit && npx expo lint && npm test && npm run build:web && npm run check-secrets; check dist/404.html contains "הדף לא נמצא" if feasible.
Do NOT run test:e2e, test:rls or db:apply (the coordinator does).

Note: B-19 moved out of this batch (it touches admin.tsx, which PR #34 also changes). Added during verification: the card shows the online badge once for online-only tutors (B-9 leftover seen on live).
