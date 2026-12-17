# Motion, micro-interactions and automations: proposals

Brief: 120-ux-motion-proposals. Scope: what would make Mifgash feel more modern
and polished, using only what is already installed (`react-native-reanimated`
4, `expo-haptics`, `expo-router`). **No new dependency is proposed.**

Every option is rated for **impact** (how much a student, parent or pro
notices it), **effort** (S under half a day, M one to two days, L more),
**risk** (regressions, platform gaps) and whether it **respects reduced
motion** (the iOS/Android "reduce motion" setting and `prefers-reduced-motion`
on the web; Reanimated's `ReduceMotion.System` and `useReducedMotion()` read
both).

## 1. What already exists

The app already has a fairly complete motion system. New work should reuse it
instead of adding parallel pieces.

| Area | Where | Reduced motion |
| --- | --- | --- |
| Motion tokens (press, expand, sheet, enter, quick, shimmer, crossfade, scroll collapse) | `src/components/motion.ts` | every token uses `ReduceMotion.System`; `crossfade` is the opacity-only fallback |
| Press feedback: spring scale to 0.97 plus a selection haptic | `PressableScale.tsx` (`haptic()`) | dims instead of scaling |
| List enter: fade + 16 px rise, 45 ms stagger, capped at 8 items | `useEnter.ts`, `Enter.tsx`; used by the dashboard, my lessons, admin, regular students, the join wizard, availability, slots | crossfade only |
| Skeleton loaders with one shared shimmer clock per group | `Skeleton.tsx`; tutor cards, booking cards, tutor page, `/book`, dashboard, profile, tab bar, slot picker, screen titles | shimmer stands still |
| Booking success moment: check springs in, 8 sparks burst, success haptic when the lesson is confirmed | `SuccessBurst.tsx` (`/book`, `/contact`) | check fades in, no sparks |
| Bottom sheets: ease-out open, drag to dismiss with velocity threshold | `BottomSheet.tsx` | opacity only |
| Favorite heart pop + haptic, optimistic with rollback | `useFavoriteToggle.ts` | no scale |
| Search hero: scroll-linked collapse and parallax; ambient background drift | `(tabs)/index.tsx`, `AmbientBackground.tsx` | static |
| Pull to refresh on search (native `RefreshControl`, web pull gesture), refresh on focus and on return to the foreground | `(tabs)/index.tsx`, `searchRefresh.ts` | system control |
| Tab bar indicator, segmented control and radius slider haptics | `TabBar.tsx`, `Segmented.tsx`, `RadiusSlider.tsx` | yes |
| Auto-hiding notices | `AutoHideNotice.tsx`, `autoHide.ts` | fade only |

Smart defaults that already exist: the student's locality is remembered on the
device; the slot picker opens on the first day with a free slot with every
period expanded; a tutor whose session starts on search lands on the dashboard.

Automations that already run on the server (no user action needed):

- Native push lesson reminders (`send-lesson-reminders`, every 30 minutes).
- Lesson reminder email 24 hours ahead (migration 0049).
- Auto-decline of pending requests after 48 hours or once the lesson start passes (0048), with a family email.
- New-tutor email alerts for saved searches (0030), with one-click unsubscribe.
- Emails to the tutor on every new booking (0039), on approval (0037), on rejection with a reason (0050), and on student or admin cancellation (0024/0043/0051).
- Family emails when a tutor confirms, declines, cancels, reschedules or deletes the account (0040/0044/0048).
- Admin email for every new tutor (0038); contact form delivery with retries (0027/0041).
- Outbox retries (up to 8 attempts, stale claims reclaimed) and hourly cleanup of stale throwaway test users.
- The "פנוי השבוע" search chip (`tutors_available_week`, 0053).

## 2. Prioritised options

### Implemented on this branch (P1)

| # | Option | Impact | Effort | Risk | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| 1 | **Nearest free slot shortcut** in the slot picker: a highlighted card "המועד הפנוי הקרוב · היום · 08:15" above the day strip; one tap picks it (booking and rescheduling) | High: the most common intent ("as soon as possible") becomes one tap | S | Low: pure helper `firstOpenSlot`, same slots the strip already shows | Yes (no motion of its own; press dims) |
| 2 | **Remember the last search filters** on the device (category, subjects, levels, bagrut units, location modes, price cap, "פנוי השבוע", gender). Not the day (goes stale) and not the locality (already remembered on its own). A `?c=` or `?mode=` link wins over what was remembered. Values are validated against the vocabulary, so an old or edited entry never reaches the query. "ניקוי" clears the memory too | High for returning parents: the music parent no longer re-selects music every visit | S | Low-medium: the applied filters are visible as chips, so nothing is hidden; e2e covers reload and link precedence | Yes (no motion) |
| 3 | **Pull to refresh on "השיעורים שלי" and the tutor dashboard** (iOS/Android), through a new optional `onRefresh` on `ScreenShell` that reuses each screen's silent reload | Medium: the gesture people try first when waiting for a confirmation | S | Low: native only; the web keeps focus refresh | Yes (system control) |
| 4 | **Outcome haptics**: `haptic('success')` when a lesson is moved or cancelled, `haptic('error')` when booking, moving or cancelling fails. Booking confirmed already had one | Medium: the result is felt before it is read | S | Low: native only, never the only feedback (the screen shows the same outcome in text) | Haptics are not motion; they follow the system haptics setting |

### Proposed next (P2), need a visual choice first

| # | Option | Impact | Effort | Risk | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| 5 | **Exit and reflow animations** for lists that lose an item (cancelled lesson, removed favorite, approved tutor on /admin): Reanimated `exiting={FadeOut}` plus `layout={LinearTransition}` so the list closes the gap smoothly | Medium | S-M | Medium: Reanimated layout animations on web are less mature; must test the static export and WebKit | Yes with `.reduceMotion(ReduceMotion.System)` |
| 6 | **"לקבוע שוב"** on a past lesson: opens the tutor's slot picker with the same lesson type, preselecting the same weekday and time next week when free | High: repeat lessons are the core of tutoring | M | Low: client only, uses `computeSlots` | Yes |
| 7 | **Add to calendar** on the booking success screen and in the lesson card: an `.ics` file (web download, native share sheet), built by a pure import-free helper | High for parents | M | Low; no dependency (plain text file) | n/a |
| 8 | **Native stack transitions per screen**: `book`, `login` and `contact` slide up as modal sheets (`presentation: 'modal'` / `animation: 'slide_from_bottom'`), profiles keep the push. Web: optional View Transitions API crossfade behind a feature check | Medium: makes the booking flow feel like a focused step | S native, M web | Medium: RTL direction must be checked on Android; web View Transitions are Chrome/Safari 18+ only | Native: the OS honours it; web: wrap in `@media (prefers-reduced-motion: no-preference)` |
| 9 | **Tab switch crossfade** (`animation: 'fade'` on the js-tabs navigator) | Low-medium | S | Medium: must confirm the option exists in this expo-router version and that the static first render is unchanged | Needs a `useReducedMotion()` switch to `'none'` |
| 10 | **Undo instead of confirm** for low-stakes actions (remove favorite, tutor hides a weekly hour): act at once, show an `AutoHideNotice` with "ביטול" for 5 seconds | Medium | M | Medium: must not be used where the server sends email at once (cancel, decline) | Yes |
| 11 | **Animated result count** on search ("נמצאו 12 מורים" ticks to the new number) and on the filter sheet button | Low | S | Low | Crossfade only |
| 12 | **Remember the sort** choice next to the filters (except "nearest" without a locality) | Low-medium | S | Low | n/a |

### Automations worth adding (P3, server work, each needs an additive migration)

| # | Option | Impact | Effort | Risk |
| --- | --- | --- | --- | --- |
| 13 | **Review nudge** the day after a confirmed lesson (email to the family, once per tutor and profile, skips profiles that already reviewed) | High for trust signals in search | M | Low: same outbox pattern as 0049 |
| 14 | **Pending request nudge to the pro** 24 hours before auto-decline ("יש לך בקשה שמחכה לאישור") | High: fewer auto-declined requests | M | Low: one more outbox row from `auto_decline_stale_requests`' query |
| 15 | **Weekly digest for pros**: next week's lessons and open hours | Medium | M | Low |

### Not recommended

- Confetti or long celebrations on every action: the booking moment already exists, more would cheapen it.
- Haptics on the web through the Vibration API: buzzes phones unexpectedly and is ignored by iOS Safari.
- A gesture or animation library (Moti, Lottie): Reanimated covers everything above.

## 3. Decisions needed

1. The nearest-slot card's look: the current outlined tinted card, or a solid button.
2. Whether remembered filters should be shown with a one-time hint ("שמרנו את הסינון מהפעם הקודמת").
3. Which P2 items to take next; 6 and 7 are the strongest.
