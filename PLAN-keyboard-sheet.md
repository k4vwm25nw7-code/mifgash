# Plan: sheet search input loses focus on every keystroke (iOS Safari)

## Root cause
- src/components/BottomSheet.tsx:99 passes an inline `onClosed={() => setMounted(false)}`, a new function on every render of BottomSheet.
- src/components/BottomSheet.tsx:119-124: one effect lists `onClosed` (and `onClose`'s siblings) in its deps and ends with `if (open) closeRef.current?.focus()`.
  Every keystroke re-renders LocalityPicker -> BottomSheet -> new onClosed -> the effect re-runs -> focus jumps to the close button -> the iOS keyboard closes.
- Second glitch: Dimensions (react-native-web) follow window.visualViewport, which iOS shrinks when the keyboard opens, so the sheet shrinks to 0.9 x the visible height but stays anchored to the bottom of the layout viewport, i.e. under the keyboard; the parent filter sheet sits under the child and the home screen shows above both.

## Goal
Typing in a sheet input keeps focus; sheets sit above the on-screen keyboard.
Non-goals: new UI, redesign of nested sheets, native (iOS/Android app) behaviour changes.

## Acceptance criteria
1. Focus moves to the close button only when the sheet opens (and not if focus is already inside the sheet, e.g. an autoFocus input), never on re-render.
2. `onClosed` is stable (useCallback) and not an effect dependency that triggers focus.
3. On web, an open sheet is lifted by the keyboard inset (window.innerHeight - visualViewport.height - visualViewport.offsetTop, 0 when zoomed or no visualViewport) so its bottom edge is at the top of the keyboard. New hook in src/lib/useKeyboardInset.ts; no new dependency.
4. `npx playwright test tests/e2e/sheet-keyboard.spec.mjs --workers=1` passes (tests a and b already exist and fail on main).
5. tsc, lint, unit tests, `npx expo export -p web --clear` pass.

## Files
- src/components/BottomSheet.tsx (focus effect split, stable onClosed, keyboard inset)
- src/lib/useKeyboardInset.ts (new)
- tests/e2e/sheet-keyboard.spec.mjs and tests/e2e/lib.mjs: already written, do not weaken.

## Verify
npx tsc --noEmit && npx expo lint && npm test
GIO_EXTRA_MODULES=/workspace/webkit-libs/gio E2E_PORT=8412 npx playwright test tests/e2e/sheet-keyboard.spec.mjs --workers=1
