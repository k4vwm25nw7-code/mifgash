# Native app infrastructure, PR A (plan)

**Goal:** Mifgash builds and works as an iOS/Android store app (Expo SDK 58, CNG, EAS profiles) using free tooling only, while the web PWA under `/mifgash` behaves exactly as before. Native-only code lives in `*.native.ts(x)` files next to the unchanged web file (web and `tsc` resolve `.ts`, Metro native picks `.native.ts`), or behind `Platform.OS`.
**Non-goals:** push notifications (PR B: expo-notifications + `push_tokens` table), DB migrations, `eas build`/`eas submit`, creating any account, store listings, expo-calendar, a native look that differs from web, touching `FilterSheet.tsx`, the domain vocabulary or the api.ts search query.

## Acceptance criteria
1. [ ] `app.json`: name `Mifgash`, `locales.he` -> `locales/he.json` (iOS `CFBundleDisplayName` and Android `app_name` both "מפגש", `ios.infoPlist.CFBundleAllowMixedLocalizations: true`), slug/scheme `mifgash`, `com.mifgash.app` on both platforms, `ios.buildNumber "1"`, `android.versionCode 1`, portrait, `ios.supportsTablet false`, `ios.config.usesNonExemptEncryption false`. Plugins: `expo-localization {supportsRTL, forcesRTL: true}`, `expo-image-picker {photosPermission: Hebrew text, cameraPermission: false, microphonePermission: false}`, the existing `expo-splash-screen` (#1E1A6B, `splash-icon.png`), and `expo-router`. `experiments.baseUrl` and the `web` block stay as they are.
2. [ ] Icons: `icon.png` is 1024x1024 RGB with no alpha (already true, now checked by a test). The adaptive foreground/background/monochrome files are already there. Only regenerate an icon if a check fails.
3. [ ] `eas.json`: `development` (developmentClient, internal, Android APK), `development-simulator` (extends development, `ios.simulator: true`), `preview` (internal, Android `buildType: apk`), `production` (`autoIncrement: true`), with `cli.appVersionSource: "remote"`.
4. [ ] Auth: `supabase.native.ts` uses AsyncStorage, `flowType: 'pkce'`, `persistSession` and `autoRefreshToken` true, `detectSessionInUrl: false`, and AppState start/stop of auto refresh. On native, `sendMagicLink` redirects to `Linking.createURL('/login')` (`mifgash://login`) and the web keeps `window.location.origin + base`. The login screen calls `useMagicLinkCallback()`: a no-op on web; on native it reads `Linking.useURL()`, runs the pure `parseAuthCallback(url)` and then `exchangeCodeForSession(code)` or shows the Hebrew error. On native the "same browser" copy reads "באותו מכשיר".
5. [ ] Links: `src/lib/publicUrl(.native).ts` provides `usePublicOrigin()` and `publicBase()`. On web these are `window.location.origin` and `EXPO_BASE_URL` (what `useClientOrigin` returns today). On native they are the constant `https://k4vwm25nw7-code.github.io` + `/mifgash` (constant in `config.ts`), so tutor and short links shared from the app are always public https URLs.
6. [ ] Clipboard and share: `src/lib/share(.native).ts` provides `copyText` and `shareLink`. Web: navigator.share or clipboard, unchanged. Native: expo-clipboard and RN `Share.share`, where `dismissedAction` counts as an abort. `CopyLink` (tutor.tsx) and `ShareProfile` (LessonExtras) use it.
7. [ ] Add to calendar: on native, `CalendarLink` becomes pressable buttons. ".ics" writes `new File(Paths.cache, icsFileName(event))` (expo-file-system) and calls `Sharing.shareAsync(uri, {mimeType: 'text/calendar', UTI: 'com.apple.ical.ics'})`. The Google link uses `Linking.openURL`. The web `<a>` stays exactly as is.
8. [ ] Avatar: `avatar.native.ts` keeps the same `chooseAndUploadAvatar` and `AvatarError` exports. It calls `launchImageLibraryAsync({mediaTypes: 'images', allowsEditing: true, aspect: [1, 1]})`, then `ImageManipulator.manipulate` crops with `coverCrop` and resizes to `AVATAR_SIZE`. It saves JPEG with compress stepping 0.85 -> 0.5 until under `AVATAR_MAX_BYTES` (size from `File.size`), then uploads the bytes (`File.arrayBuffer()`, because RN fetch blobs upload empty) to `<uid>/avatar.jpg`. The only api.ts change is that `uploadAvatar` also accepts `ArrayBuffer`.
9. [ ] Native audit fixes, web output unchanged:
   - `ScreenShell` wraps its scroll view in `KeyboardAvoidingView` (iOS `padding`, other platforms none) with `keyboardShouldPersistTaps="handled"`. This covers login, become-tutor, availability, book and admin.
   - `_layout` adds `<StatusBar style="light" />`.
   - BottomSheet gets `statusBarTranslucent`/`navigationBarTranslucent` on native, and its keydown listener stays web-only.
   - ContactBlock `target` links open with Linking on native.
   - Everything else is checked by the native export: boxShadow strings, `userSelect`, and Reanimated expand.
10. [ ] `npx expo install --fix`: expo ~58.1.3 and expo-router ~58.1.x. `npx expo-doctor` is clean.
11. [ ] Docs:
    - AGENTS.md: stack is now "web + iOS/Android"; add the native commands; Expo Go limits (no forced RTL, no `mifgash://` magic link, so use a dev build); `.native.ts` convention; done definition adds the prebuild and export checks.
    - README: running on iOS simulator, Android emulator and Expo Go; how EAS profiles work.
    - README release checklist, with Gilad's steps marked: Expo account, Apple Developer $99/yr, Google Play $25 one-time, first TestFlight/Play internal submission. The coordinator adds `mifgash://**` to the Supabase auth redirect allow-list through the Management API.

## Files
- `app.json`, `eas.json` (new), `locales/he.json` (new), `package.json`/`package-lock.json`
- New deps, all installed with `npx expo install`, one reason each: `expo-localization` (RTL plugin), `@react-native-async-storage/async-storage` (session storage), `expo-clipboard`, `expo-sharing` + `expo-file-system` (.ics), `expo-image-picker` + `expo-image-manipulator` (avatar), `expo-dev-client` (development profile)
- `src/lib/{supabase,avatar,publicUrl,share}.native.ts`, `src/lib/{publicUrl,share,authCallback}.ts` (authCallback is pure and import-free), `src/lib/useMagicLinkCallback(.native).ts`
- Edits: `src/lib/api.ts` (sendMagicLink redirect, uploadAvatar type only), `src/lib/calendar.ts` (`icsFileName`), `src/lib/config.ts` (`PUBLIC_WEB_URL`), `src/app/{_layout,login,tutor,dashboard}.tsx`, `src/components/{LessonExtras,ScreenShell,BottomSheet,ContactBlock}.tsx`
- `AGENTS.md`, `README.md`

## Tests
- `tests/unit/authCallback.test.ts`: code in query; `error_description` in query or hash; foreign scheme or path, and no code -> null.
- `calendar.test.ts`: `icsFileName` uses the Israel-time start, is ASCII-safe and ends in `.ics`.
- `tests/unit/appConfig.test.ts`: reads app.json (ids, scheme, versions, RTL plugin, permissions; no camera or mic) and the PNG IHDR of `icon.png` (1024x1024, colour type 2, no alpha).
- E2E: all 18 existing specs unchanged and green (the web paths are byte-for-byte the same code).

## Verify
```bash
npx tsc --noEmit && npx expo lint && npm test && npx expo-doctor
npm run test:e2e && npm run build:web
npx expo prebuild --clean --no-install --platform ios && npx expo prebuild --clean --no-install --platform android
rm -rf ios android && git status --short   # must not list ios/ or android/ (gitignored)
npx expo export --platform ios && npx expo export --platform android
file assets/images/icon.png                # "RGB", not "RGBA"
npm run check-secrets && bash scripts/check-secrets.sh --self-test
```

## Risks
- There is no Mac or device, so native runtime behaviour (RTL mirroring of `textAlign: 'left'`/absolute offsets, multi-weight Heebo via `fontDefinitions`, Android keyboard with edge-to-edge) can't be seen. These are listed in the README checklist for the first dev build.
- PKCE on native needs the link opened on the same device, and only works after `mifgash://**` is allow-listed. Gmail in-app browsers may not hand off the scheme. Fallback for later: OTP code entry.
- Forced RTL needs a native build and is ignored by Expo Go.
- Expo's Supabase guide now suggests the expo-sqlite localStorage shim. AsyncStorage was chosen as briefed. Both work.
