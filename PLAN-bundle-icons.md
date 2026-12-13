# PLAN: smaller JS and icon font (backlog B-7)

## Goal
Cut JS and font bytes on first load of the web app without changing how anything looks or behaves. Measured: __common is 2.0 MB raw / 494 KB gz; @expo/vector-icons alone is ~455 KB raw of it (the whole icon-set glyph maps, though only Ionicons with ~16 glyphs is used); the Ionicons TTF is 390 KB.

## Non-goals
No change to reanimated, gesture-handler, supabase or routing. No new npm dependency. No visual change. Do not touch Heebo fonts (already ~56 KB each, font-display swap).

## Acceptance criteria
1. One new component src/components/Icon.tsx: `createIconSet(glyphMap, 'MifgashIcons', fontModule)` from '@expo/vector-icons' (or the same API from '@expo/vector-icons/createIconSet') with a glyph map containing ONLY the Ionicons names the app uses (grep every `name=` / `icon:` value passed to Ionicons in src/, including dynamic ones such as `${item.icon}-outline` variants, so no used name is missing). Typed so a name outside the map is a TypeScript error.
2. A subset font assets/fonts/MifgashIcons.ttf generated from node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf with fonttools (`pyftsubset --unicodes=...` using the codepoints from node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json). Commit a small script scripts/build-icon-font.sh (or .mjs calling pyftsubset) that regenerates font + glyph map from the list of used names, and mention it in README/AGENTS.md. Result must be < 15 KB.
3. Every `import { Ionicons } from '@expo/vector-icons'` in src/ is replaced by the new Icon component; no import from the bare '@expo/vector-icons' remains (it pulls every icon set into the bundle).
4. Verify with `npx expo export -p web --clear --source-maps`: @expo/vector-icons contribution in __common drops to a few KB; report before/after of __common gz size (before: 493896 bytes) and the font file size. Use `python3 /workspace/apps/mifgash-b7-logs/analyze.py dist` for the per-package breakdown (read-only helper).
5. Icons still render on web: write a unit test only if there is pure logic; otherwise the coordinator checks screenshots. A unit test that every name used in src/ exists in the glyph map is welcome (parse source with a regex).

## Files
src/components/Icon.tsx (new), the 8 files importing Ionicons (profile.tsx, BecomeTutorCard, FavoriteButton, FilterSheet, LocalityCoverage, LocalityFilter, LocalityPicker, RadiusSlider, TabBar), assets/fonts/MifgashIcons.ttf (new), scripts/build-icon-font.*, tests/unit/icons.test.ts, README/AGENTS.md note.
Save plan copy in PLAN-bundle-icons.md (do not edit PLAN.md).

## Verify
npx tsc --noEmit && npx expo lint && npm test && npx expo export -p web --clear && npm run check-secrets
Do NOT run test:e2e, test:rls, seed or db:apply.
