# Google Calendar for pros and students

A pro or a student connects Google Calendar once from the profile screen. Confirming a lesson creates an event in each connected calendar (the pro's, and the student's); cancelling, declining or moving a confirmed lesson deletes or replaces it. The booking still succeeds when Google is down, nobody is connected, or the secrets below are missing. Students use the same OAuth client, redirect URI and secrets as pros.

No secret belongs in this repo. The anon key already in `src/lib/config.ts` is public. The three values below are Supabase function secrets only.

## Google Cloud Console

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select or create a project.
2. APIs & Services → Library → enable **Google Calendar API**.
3. APIs & Services → OAuth consent screen.
   - User type: External (or Internal if the Cloud org is Workspace-only).
   - App name: Comen. Support email: the operator address.
   - Scopes (Data access): add exactly
     - `https://www.googleapis.com/auth/calendar.events`
     - `https://www.googleapis.com/auth/userinfo.email`
   - While the app is in **Testing**, add each pro's and student's Google account under Test users. Unlisted accounts cannot complete consent. Publishing the app is a separate Google verification step and is not required for test users.
4. APIs & Services → Credentials → Create credentials → OAuth client ID → **Web application**.
5. Authorized redirect URI (exact, one entry):

   `https://splafkvueovbfavyllfd.supabase.co/functions/v1/google-calendar-auth`

6. Authorized JavaScript origins. Add the current site and leave the previous host until old links are gone:

   `https://comen-il.pages.dev`

   `https://mifgash-il.pages.dev`

   The Cloud Console client may still list only `https://mifgash-il.pages.dev`. Add `https://comen-il.pages.dev` there. This repository does not change the Google Cloud client.

7. Copy the client id and client secret into the Supabase secrets in the next section. Do not paste them into the app, a migration, or this file.

The connect button on the web profile is a full-page POST so the browser can keep a first-party cookie on the function host. The callback checks that cookie against the signed `state` and a one-time nonce, then redirects to `https://comen-il.pages.dev/profile?gcal=connected` or `?gcal=error`. Missing secrets redirect to `?gcal=unconfigured`, and a JSON client receives HTTP 503 `{ "error": "not_configured" }`. CORS on the function accepts both Pages origins and localhost.

## Supabase secrets

From a machine that is already logged in to the Supabase CLI, with the project ref `splafkvueovbfavyllfd`:

```bash
supabase secrets set \
  GOOGLE_CALENDAR_CLIENT_ID='…' \
  GOOGLE_CALENDAR_CLIENT_SECRET='…' \
  GOOGLE_CALENDAR_STATE_SECRET='…' \
  --project-ref splafkvueovbfavyllfd
```

`GOOGLE_CALENDAR_STATE_SECRET` is a long random string (at least 16 characters) used only to sign the OAuth `state`. Generate it locally. It is not a Google value.

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are already present in the function runtime.

## Deploy

The callback is a browser redirect from Google and has no user JWT, so only the auth function is deployed with JWT verification off. The sync function keeps the default check.

```bash
supabase functions deploy google-calendar-auth --no-verify-jwt --project-ref splafkvueovbfavyllfd
supabase functions deploy google-calendar-sync --project-ref splafkvueovbfavyllfd
```

Apply `supabase/migrations/*_google_calendar.sql` with `npm run db:apply` before expecting the profile card to load a connection. Until that migration is applied, the card shows a load error and booking changes are unchanged.

## What is stored

`tutor_google_calendar_tokens` holds the refresh token, the access token, its expiry, the calendar id (`primary`), and the Google email. RLS is on and `anon` / `authenticated` have no grants. The signed-in pro reads only `connected`, `google_email`, and `connected_at` from `my_google_calendar_status()`. `bookings.google_calendar_event_id` is nullable and is not granted to clients; the sync function writes it.

Disconnect revokes the refresh token (best effort) and deletes the row. Events already on the calendar stay there. Cancelling a lesson deletes that lesson's event. Deleting an account does not call Google.

Students: `student_google_calendar_tokens` (keyed by login, same columns), `student_google_oauth_states` and `student_google_calendar_events` (one event id per booking and student login) have RLS on and no client grants (migration `*_student_google_calendar.sql`). The signed-in student reads only `my_student_google_calendar_status()`. The connect and disconnect requests send `audience=student`; that flow needs a family membership (every student login), while a request without an audience is the pro flow and still needs a tutors row. The callback knows whose connection it is from the nonce table that held its nonce. Each booking reaches the family's parents and a child login linked to the booking's profile, never a sibling; the event title names the pro and links to my lessons.

Confirm, decline, cancel, and reschedule in the app, and a booking that a pro confirms automatically, call `google-calendar-sync` after the booking RPC has succeeded. The call is not awaited. A 404 or 410 from Google on delete is treated as already gone.
