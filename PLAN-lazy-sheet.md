# PLAN: load the bottom sheet (and gesture-handler) lazily (backlog B-7 follow-up)

## Goal
react-native-gesture-handler is ~272 KB raw in the main web chunk but is only used by src/components/BottomSheet.tsx (via usePanGesture / GestureDetector / GestureHandlerRootView). Every page statically imports BottomSheet (NavMenu is on all pages). Move it into an async chunk that loads after first paint, with no visible change.

## Non-goals
No change to sheet look, animation or behaviour once loaded. No new dependency. Do not touch reanimated usage elsewhere.

## Acceptance criteria
1. New src/components/LazySheet.tsx exporting `BottomSheet` with the same props as the real one (re-use `ComponentProps<typeof RealBottomSheet>` via a type-only import), implemented with React.lazy(() => import('./BottomSheet')) and a Suspense fallback of null. It renders nothing until the sheet has been opened once (`open` true), and stays mounted afterwards so the close animation works. It prefetches the chunk when the browser is idle after first load (requestIdleCallback with setTimeout fallback, web only; guard for native/SSR: no window access during render) so the first tap does not wait for the network.
2. NavMenu.tsx, FilterSheet.tsx, LocalityPicker.tsx and src/app/tutor.tsx import BottomSheet from the lazy wrapper (no static import of './BottomSheet' remains except inside LazySheet's dynamic import and the type import).
3. Verify with `npx expo export -p web --clear --source-maps` and `python3 /workspace/apps/mifgash-b7-logs/analyze.py dist`: react-native-gesture-handler no longer appears in __common or entry; report gz size of __common/entry before (__common 352908 B, entry 301765 B) and after, and the new async chunk file name/size.
4. Keep static export working (dist/*.html all produced) and 404.html copy.

## Files
src/components/LazySheet.tsx (new), src/components/NavMenu.tsx, src/components/FilterSheet.tsx, src/components/LocalityPicker.tsx, src/app/tutor.tsx.
Save plan copy as PLAN-lazy-sheet.md (do not edit PLAN.md).

## Verify
npx tsc --noEmit && npx expo lint && npm test && npx expo export -p web --clear && npm run check-secrets
Do NOT run test:e2e, test:rls, seed or db:apply. Do not edit admin.tsx, profile.tsx, privacy.tsx, migrations.
