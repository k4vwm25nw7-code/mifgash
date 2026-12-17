# Native release prep (brief 240)

No EAS build, no Apple Team ID, and no change to existing RLS. `push_tokens` (migration 0015) already stores a device token for the signed-in user only, written through `register_push_token` and deleted by the owner. The native client asks after a booking or from the profile, never at launch. Web push is a no-op.

## PR 1 — send switch

Gate `send-lesson-reminders` on `NOTIFY_PUSH_ENABLED=true`. Unset means off. Do not deploy the function and do not set the secret: the copy already running still reads `PUSH_SENDER_ENABLED`. Pure tests cover token save/remove and the flag.

## PR 2 — store config and native fixes

- `app.json`: Hebrew photo permission in `infoPlist`, RTL already forced, `associatedDomains` and an Android https intent filter for `mifgash-il.pages.dev`. No `apple-app-site-association` file (needs the Team ID).
- Sheets and the sticky screen footer move with the keyboard. Android full screens keep relying on `softwareKeyboardLayoutMode: resize` so the inset is not applied twice. A brand-colored strip stays under the status icons when a `ScreenShell` page scrolls.
- `STORE.md`: device-test checklist, and what stays blocked on Apple (Team ID, APNs key, AASA, TestFlight).

## Not in this lane

Certificates, APNs, FCM, TestFlight, Play signing, asset links, and any store build.
