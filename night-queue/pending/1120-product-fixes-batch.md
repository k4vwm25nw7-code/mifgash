# Product fixes batch (Gilad decisions, Dec 19)

Implement all five product fixes below on one branch, with tests and verification.

1. Remove "הוספה ליומן" (ICS download) from the pro dashboard (`src/app/(tabs)/dashboard.tsx`) and any now-unused ICS helper/component code if nothing else uses it. Google Calendar automatic sync from the profile stays untouched. Update any unit or E2E test (e.g. lessons spec) that expected the ICS download button on the pro dashboard.
2. Place bagrut units (`יחידות בגרות`) directly UNDER levels (`שלבים`) everywhere in the app. Check the pro signup wizard, edit profile (`become-tutor`), and the search/filter sheet (`FilterSheet`), and align all of them so bagrut units always appear below levels (only when bagrut is selected, preserving existing visibility logic).
3. Saved alerts: save `gender` and `bagrut_units` in saved alerts in addition to the existing fields (domain, subjects, levels, locality, mode, max price). Do NOT save "פנוי השבוע" (`availableThisWeek`). Update DB schema/migration and RPC if `tutor_alerts` needs columns, update `browseQueryToAlertPayload`, the alert summary text shown in the profile, the alert-matching edge function, and unit/E2E tests.
4. Anonymous review author label: change `"תלמיד/ה"` to `"אנונימי"` wherever anonymous/nameless review authors are displayed (and update tests).
5. Remove the slide-in animation when switching between "קרובים" and "עברו" in `src/app/(tabs)/my-bookings.tsx` (and its card/list entrance animation if defined in a child component) so switching between upcoming and past lessons is immediate without cards sliding in from the side.

Verify with `npx tsc --noEmit`, `npx expo lint`, `npm test`, and relevant Playwright E2E specs.
