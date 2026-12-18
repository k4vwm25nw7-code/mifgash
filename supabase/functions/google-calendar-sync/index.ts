// Creates or deletes the pro's Google Calendar event after a booking change.
// verify_jwt stays on. A Google or config failure is not a booking failure:
// the handler answers 200 with ok:false, or 503 when the secrets are missing.
// Logs are fixed strings: never a token, an email, or an event id.
import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  bookingCalendarUrl,
  googleCalendarConfig,
  runCalendarSync,
  safeEventId,
  stringList,
  type StoredTokens,
  type SyncBooking,
} from './calendar.ts';

const MAX_BODY_BYTES = 2 * 1024;
const ALLOWED_ORIGIN = 'https://mifgash-il.pages.dev';
const LOCALHOST = /^http:\/\/localhost(:\d+)?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function originAllowed(origin: string | null): boolean {
  return origin === null || origin === ALLOWED_ORIGIN || LOCALHOST.test(origin);
}

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    Vary: 'Origin',
  };
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const allowed = originAllowed(origin);
  const headers = corsHeaders(allowed ? origin : null);
  const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers });
  if (!allowed) return json(403, { error: 'forbidden' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const config = googleCalendarConfig({
    GOOGLE_CALENDAR_CLIENT_ID: Deno.env.get('GOOGLE_CALENDAR_CLIENT_ID'),
    GOOGLE_CALENDAR_CLIENT_SECRET: Deno.env.get('GOOGLE_CALENDAR_CLIENT_SECRET'),
    GOOGLE_CALENDAR_STATE_SECRET: Deno.env.get('GOOGLE_CALENDAR_STATE_SECRET'),
  });
  if (!config) return json(503, { error: 'not_configured' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!supabaseUrl || !serviceKey || !anonKey || !token || token === anonKey) return json(401, { error: 'unauthorized' });

  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return json(415, { error: 'unsupported_media_type' });
  }
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return json(413, { error: 'too_large' });
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return json(413, { error: 'too_large' });
  let bookingId = '';
  try {
    const parsed = JSON.parse(text) as { booking_id?: unknown };
    if (typeof parsed.booking_id === 'string') bookingId = parsed.booking_id;
  } catch {
    return json(400, { error: 'bad_request' });
  }
  if (!UUID_RE.test(bookingId)) return json(400, { error: 'bad_request' });

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) return json(401, { error: 'unauthorized' });
  const visible = await userClient.from('bookings').select('id').eq('id', bookingId).maybeSingle();
  if (visible.error || !visible.data) return json(404, { error: 'not_found' });

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const loaded = await db
    .from('bookings')
    .select(
      'id, status, tutor_id, student_name, starts_at, ends_at, google_calendar_event_id, lesson_types(name), tutors(online, in_person, at_home, regions)',
    )
    .eq('id', bookingId)
    .maybeSingle();
  if (loaded.error || !loaded.data) {
    console.error('google-calendar-sync: booking read failed');
    return json(200, { ok: false });
  }
  const row = loaded.data as {
    status: string;
    tutor_id: string | null;
    student_name: string | null;
    starts_at: string;
    ends_at: string;
    google_calendar_event_id: string | null;
    lesson_types: { name: string } | { name: string }[] | null;
    tutors:
      | { online: boolean; in_person: boolean; at_home: boolean; regions: string[] | null }
      | { online: boolean; in_person: boolean; at_home: boolean; regions: string[] | null }[]
      | null;
  };
  let tokens: StoredTokens | null = null;
  if (row.tutor_id) {
    const tokenRow = await db
      .from('tutor_google_calendar_tokens')
      .select('refresh_token, access_token, access_token_expires_at, calendar_id')
      .eq('tutor_id', row.tutor_id)
      .maybeSingle();
    if (tokenRow.error) {
      console.error('google-calendar-sync: token read failed');
      return json(200, { ok: false });
    }
    if (tokenRow.data?.refresh_token) {
      tokens = {
        refreshToken: tokenRow.data.refresh_token,
        accessToken: tokenRow.data.access_token,
        accessTokenExpiresAt: tokenRow.data.access_token_expires_at,
        calendarId: tokenRow.data.calendar_id || 'primary',
      };
    }
  }
  const tutor = one(row.tutors);
  const lesson = one(row.lesson_types);
  const booking: SyncBooking = {
    status: row.status,
    eventId: row.google_calendar_event_id,
    lessonName: lesson?.name ?? '',
    studentName: row.student_name ?? '',
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    online: tutor?.online === true,
    inPerson: tutor?.in_person === true,
    atHome: tutor?.at_home === true,
    regions: stringList(tutor?.regions),
    bookingUrl: bookingCalendarUrl(),
    bookingId,
  };
  let outcome;
  try {
    outcome = await runCalendarSync({
      booking,
      tokens,
      config,
      nowMs: Date.now(),
      fetchImpl: fetch,
    });
  } catch {
    console.error('google-calendar-sync: sync failed');
    return json(200, { ok: false });
  }
  if (outcome.tokenUpdate && row.tutor_id) {
    const patch: { access_token: string; access_token_expires_at: string; updated_at: string; refresh_token?: string } = {
      access_token: outcome.tokenUpdate.accessToken,
      access_token_expires_at: outcome.tokenUpdate.expiresAt,
      updated_at: new Date().toISOString(),
    };
    if (outcome.tokenUpdate.refreshToken) patch.refresh_token = outcome.tokenUpdate.refreshToken;
    const saved = await db.from('tutor_google_calendar_tokens').update(patch).eq('tutor_id', row.tutor_id);
    if (saved.error) console.error('google-calendar-sync: token update failed');
  }
  if (outcome.clearEventId) {
    const cleared = await db.from('bookings').update({ google_calendar_event_id: null }).eq('id', bookingId);
    if (cleared.error) console.error('google-calendar-sync: event clear failed');
  } else if (outcome.ok && outcome.eventId && outcome.eventId !== row.google_calendar_event_id && safeEventId(outcome.eventId)) {
    const saved = await db.from('bookings').update({ google_calendar_event_id: outcome.eventId }).eq('id', bookingId);
    if (saved.error) console.error('google-calendar-sync: event save failed');
  }
  if (!outcome.ok) console.error('google-calendar-sync: google request failed');
  return json(200, { ok: outcome.ok, skipped: outcome.skipped ?? null });
});
