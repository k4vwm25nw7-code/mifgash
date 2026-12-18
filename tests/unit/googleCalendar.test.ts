/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  GCAL_COPY,
  accessTokenUsable,
  buildCalendarEvent,
  calendarAudience,
  calendarTables,
  exchangeAuthCode,
  gcalBannerText,
  gcalCardState,
  gcalQueryFeedback,
  googleCalendarConfig,
  googleConsentUrl,
  googleRedirectUri,
  jerusalemDateTime,
  mayConnectCalendar,
  planCalendarSync,
  profileReturnUrl,
  refreshAccessToken,
  revokeGoogleToken,
  runCalendarSync,
  signOAuthState,
  studentCalendarUserIds,
  studentSyncBooking,
  verifyOAuthState,
  type StoredTokens,
  type SyncBooking,
} from '../../src/lib/googleCalendar.ts';

const SECRET = 'state-secret-value';
const TUTOR = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-06-01T12:00:00.000Z');

function booking(patch: Partial<SyncBooking> = {}): SyncBooking {
  return {
    status: 'confirmed',
    eventId: null,
    lessonName: 'אימון',
    studentName: 'נועה',
    startsAt: '2026-01-15T08:00:00.000Z',
    endsAt: '2026-01-15T09:00:00.000Z',
    online: true,
    inPerson: false,
    atHome: false,
    regions: [],
    bookingUrl: 'https://mifgash-il.pages.dev/dashboard',
    ...patch,
  };
}

function tokens(patch: Partial<StoredTokens> = {}): StoredTokens {
  return {
    refreshToken: 'refresh-token-value',
    accessToken: 'access-token-value',
    accessTokenExpiresAt: new Date(NOW + 3_600_000).toISOString(),
    calendarId: 'primary',
    ...patch,
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('OAuth state', () => {
  it('round-trips a signed state and rejects tampering, expiry, and the wrong secret', async () => {
    const exp = NOW + 5 * 60_000;
    const state = await signOAuthState({ tutorId: TUTOR, exp, nonce: 'nonce-value-123456' }, SECRET);
    assert.ok(state);
    assert.deepEqual(await verifyOAuthState(state, SECRET, NOW), {
      tutorId: TUTOR,
      nonce: 'nonce-value-123456',
      exp,
    });
    assert.equal(await verifyOAuthState(state, 'another-secret-value', NOW), null);
    assert.equal(await verifyOAuthState(`${state}x`, SECRET, NOW), null);
    const [payload, sig] = state.split('.');
    assert.equal(await verifyOAuthState(`${payload}x.${sig}`, SECRET, NOW), null);
    assert.equal(await verifyOAuthState(state, SECRET, exp + 60_000), null);
    const tooFar = await signOAuthState({ tutorId: TUTOR, exp: NOW + 60 * 60_000, nonce: 'nonce-value-123456' }, SECRET);
    assert.ok(tooFar);
    assert.equal(await verifyOAuthState(tooFar, SECRET, NOW), null);
    assert.equal(await signOAuthState({ tutorId: 'not-a-uuid', exp, nonce: 'nonce-value-123456' }, SECRET), null);
    assert.equal(await signOAuthState({ tutorId: TUTOR, exp, nonce: 'short' }, SECRET), null);
    assert.equal(await verifyOAuthState('no-dot', SECRET, NOW), null);
    assert.equal(await verifyOAuthState(state, 'short', NOW), null);
  });
});

describe('Google config and consent URL', () => {
  it('stays unconfigured until every secret is present', () => {
    assert.equal(googleCalendarConfig({}), null);
    assert.equal(
      googleCalendarConfig({
        GOOGLE_CALENDAR_CLIENT_ID: 'client-id',
        GOOGLE_CALENDAR_CLIENT_SECRET: 'client-secret',
        GOOGLE_CALENDAR_STATE_SECRET: 'short',
      }),
      null,
    );
    assert.deepEqual(
      googleCalendarConfig({
        GOOGLE_CALENDAR_CLIENT_ID: ' client-id ',
        GOOGLE_CALENDAR_CLIENT_SECRET: 'client-secret',
        GOOGLE_CALENDAR_STATE_SECRET: SECRET,
      }),
      { clientId: 'client-id', clientSecret: 'client-secret', stateSecret: SECRET },
    );
  });

  it('builds the consent URL and a fixed profile return', () => {
    const redirectUri = googleRedirectUri('https://splafkvueovbfavyllfd.supabase.co/');
    assert.equal(redirectUri, 'https://splafkvueovbfavyllfd.supabase.co/functions/v1/google-calendar-auth');
    const url = new URL(googleConsentUrl({ clientId: 'client-id', redirectUri, state: 'abc.def' }));
    assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
    assert.equal(url.searchParams.get('client_id'), 'client-id');
    assert.equal(url.searchParams.get('redirect_uri'), redirectUri);
    assert.equal(url.searchParams.get('response_type'), 'code');
    assert.equal(url.searchParams.get('access_type'), 'offline');
    assert.equal(url.searchParams.get('prompt'), 'consent');
    assert.equal(url.searchParams.get('scope'), 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email');
    assert.equal(url.searchParams.get('state'), 'abc.def');
    assert.equal(profileReturnUrl('connected'), 'https://mifgash-il.pages.dev/profile?gcal=connected');
    assert.equal(profileReturnUrl('error'), 'https://mifgash-il.pages.dev/profile?gcal=error');
    assert.equal(profileReturnUrl('unconfigured'), 'https://mifgash-il.pages.dev/profile?gcal=unconfigured');
  });
});

describe('event payload in Asia/Jerusalem', () => {
  it('uses Israel wall time in winter and summer', () => {
    assert.equal(jerusalemDateTime('2026-01-15T08:00:00.000Z'), '2026-01-15T10:00:00');
    assert.equal(jerusalemDateTime('2026-07-15T07:00:00.000Z'), '2026-07-15T10:00:00');
    const winter = buildCalendarEvent(booking());
    assert.ok(winter);
    assert.equal(winter.start.dateTime, '2026-01-15T10:00:00');
    assert.equal(winter.end.dateTime, '2026-01-15T11:00:00');
    assert.equal(winter.start.timeZone, 'Asia/Jerusalem');
    assert.equal(winter.end.timeZone, 'Asia/Jerusalem');
    assert.equal(winter.summary, 'אימון · נועה');
    assert.equal(winter.location, 'אונליין');
    assert.match(winter.description, /https:\/\/mifgash-il\.pages\.dev\/dashboard/);
    const summer = buildCalendarEvent(
      booking({
        startsAt: '2026-07-15T07:00:00.000Z',
        endsAt: '2026-07-15T08:00:00.000Z',
        online: false,
        inPerson: true,
        regions: ['מרכז'],
      }),
    );
    assert.equal(summer?.start.dateTime, '2026-07-15T10:00:00');
    assert.equal(summer?.location, 'מרכז');
    assert.equal(buildCalendarEvent(booking({ endsAt: '2026-01-15T08:00:00.000Z' })), null);
  });
});

describe('token refresh', () => {
  it('refreshes only an expired access token', async () => {
    assert.equal(accessTokenUsable(new Date(NOW + 120_000).toISOString(), NOW), true);
    assert.equal(accessTokenUsable(new Date(NOW + 30_000).toISOString(), NOW), false);
    assert.equal(accessTokenUsable(null, NOW), false);
    const calls: string[] = [];
    const refreshed = await refreshAccessToken({
      fetchImpl: async (input, init) => {
        calls.push(String(input));
        const body = String(init?.body);
        assert.match(body, /grant_type=refresh_token/);
        assert.match(body, /refresh_token=refresh-token-value/);
        assert.doesNotMatch(body, /access-token-value/);
        return jsonResponse(200, { access_token: 'ya29.new-token', expires_in: 3600, refresh_token: 'rotated-refresh' });
      },
      clientId: 'client-id',
      clientSecret: 'client-secret',
      refreshToken: 'refresh-token-value',
      nowMs: NOW,
    });
    assert.equal(refreshed.ok, true);
    if (refreshed.ok) {
      assert.equal(refreshed.update.accessToken, 'ya29.new-token');
      assert.equal(refreshed.update.refreshToken, 'rotated-refresh');
      assert.equal(refreshed.update.expiresAt, new Date(NOW + 3_600_000).toISOString());
    }
    assert.deepEqual(calls, ['https://oauth2.googleapis.com/token']);
    const failed = await refreshAccessToken({
      fetchImpl: async () => jsonResponse(400, { error: 'invalid_grant' }),
      clientId: 'client-id',
      clientSecret: 'client-secret',
      refreshToken: 'refresh-token-value',
      nowMs: NOW,
    });
    assert.equal(failed.ok, false);
    const thrown = await refreshAccessToken({
      fetchImpl: async () => {
        throw new Error('offline');
      },
      clientId: 'client-id',
      clientSecret: 'client-secret',
      refreshToken: 'refresh-token-value',
      nowMs: NOW,
    });
    assert.equal(thrown.ok, false);
  });
});

describe('confirm and cancel sync', () => {
  it('creates on confirm, updates an existing event, and skips when disconnected', async () => {
    assert.deepEqual(planCalendarSync('confirmed', null, false), { action: 'skip', reason: 'not_connected' });
    assert.deepEqual(planCalendarSync('confirmed', null, true), { action: 'upsert', eventId: null });
    assert.deepEqual(planCalendarSync('cancelled', 'evt123', true), { action: 'delete', eventId: 'evt123' });
    assert.deepEqual(planCalendarSync('pending', null, true), { action: 'skip', reason: 'no_event' });

    const calls: { url: string; method: string }[] = [];
    const created = await runCalendarSync({
      booking: booking(),
      tokens: tokens(),
      config: { clientId: 'client-id', clientSecret: 'client-secret' },
      nowMs: NOW,
      fetchImpl: async (input, init) => {
        calls.push({ url: String(input), method: init?.method ?? 'GET' });
        assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer access-token-value');
        const body = JSON.parse(String(init?.body));
        assert.equal(body.start.timeZone, 'Asia/Jerusalem');
        assert.equal(body.start.dateTime, '2026-01-15T10:00:00');
        return jsonResponse(200, { id: 'evt123abc' });
      },
    });
    assert.equal(created.ok, true);
    assert.equal(created.eventId, 'evt123abc');
    assert.equal(created.clearEventId, false);
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/calendars\/primary\/events$/);
    assert.equal(calls[0].method, 'POST');

    const updated = await runCalendarSync({
      booking: booking({ eventId: 'evt123abc' }),
      tokens: tokens(),
      config: { clientId: 'client-id', clientSecret: 'client-secret' },
      nowMs: NOW,
      fetchImpl: async (_input, init) => {
        assert.equal(init?.method, 'PATCH');
        return jsonResponse(200, { id: 'evt123abc' });
      },
    });
    assert.equal(updated.ok, true);
    assert.equal(updated.eventId, 'evt123abc');

    const skipped = await runCalendarSync({
      booking: booking(),
      tokens: null,
      config: { clientId: 'client-id', clientSecret: 'client-secret' },
      nowMs: NOW,
      fetchImpl: async () => {
        throw new Error('should not be called');
      },
    });
    assert.equal(skipped.ok, true);
    assert.equal(skipped.skipped, 'not_connected');
  });

  it('deletes on cancel, treats 404 and 410 as already gone, and does not throw on Google errors', async () => {
    for (const status of [204, 404, 410]) {
      const outcome = await runCalendarSync({
        booking: booking({ status: 'cancelled', eventId: 'evt123abc' }),
        tokens: tokens(),
        config: { clientId: 'client-id', clientSecret: 'client-secret' },
        nowMs: NOW,
        fetchImpl: async (_input, init) => {
          assert.equal(init?.method, 'DELETE');
          return new Response(null, { status });
        },
      });
      assert.equal(outcome.ok, true, `status ${status}`);
      assert.equal(outcome.clearEventId, true);
      assert.equal(outcome.eventId, null);
    }

    const failed = await runCalendarSync({
      booking: booking({ status: 'cancelled', eventId: 'evt123abc' }),
      tokens: tokens(),
      config: { clientId: 'client-id', clientSecret: 'client-secret' },
      nowMs: NOW,
      fetchImpl: async () => jsonResponse(500, { error: 'backend' }),
    });
    assert.equal(failed.ok, false);
    assert.equal(failed.clearEventId, false);
    assert.equal(failed.eventId, 'evt123abc');

    const exploded = await runCalendarSync({
      booking: booking(),
      tokens: tokens(),
      config: { clientId: 'client-id', clientSecret: 'client-secret' },
      nowMs: NOW,
      fetchImpl: async () => {
        throw new Error('network');
      },
    });
    assert.equal(exploded.ok, false);
    assert.equal(exploded.clearEventId, false);

    const calls: string[] = [];
    const recreated = await runCalendarSync({
      booking: booking({ eventId: 'evtMissing' }),
      tokens: tokens({ accessTokenExpiresAt: new Date(NOW - 1000).toISOString() }),
      config: { clientId: 'client-id', clientSecret: 'client-secret' },
      nowMs: NOW,
      fetchImpl: async (input, init) => {
        const url = String(input);
        calls.push(`${init?.method ?? 'GET'} ${url}`);
        if (url.endsWith('/token')) return jsonResponse(200, { access_token: 'ya29.fresh-token', expires_in: 1800 });
        if (init?.method === 'PATCH') return new Response(null, { status: 404 });
        assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer ya29.fresh-token');
        return jsonResponse(200, { id: 'evtNew123' });
      },
    });
    assert.equal(recreated.ok, true);
    assert.equal(recreated.eventId, 'evtNew123');
    assert.equal(recreated.tokenUpdate?.accessToken, 'ya29.fresh-token');

    let eventCalls = 0;
    const retried = await runCalendarSync({
      booking: booking(),
      tokens: tokens(),
      config: { clientId: 'client-id', clientSecret: 'client-secret' },
      nowMs: NOW,
      fetchImpl: async (input) => {
        const url = String(input);
        if (url.endsWith('/token')) return jsonResponse(200, { access_token: 'ya29.after-401', expires_in: 1200 });
        eventCalls += 1;
        if (eventCalls === 1) return jsonResponse(401, { error: 'unauthorized' });
        return jsonResponse(200, { id: 'evtAfter401' });
      },
    });
    assert.equal(retried.ok, true);
    assert.equal(retried.eventId, 'evtAfter401');
    assert.equal(retried.tokenUpdate?.accessToken, 'ya29.after-401');
    assert.equal(calls[0].startsWith('POST https://oauth2.googleapis.com/token'), true);
    assert.match(calls[1], /PATCH /);
    assert.match(calls[2], /POST /);
  });
});

describe('code exchange and revoke', () => {
  it('reads the auth-code response and treats an already-revoked token as done', async () => {
    const exchanged = await exchangeAuthCode({
      fetchImpl: async () => jsonResponse(200, { access_token: 'ya29.access-token', expires_in: 100, refresh_token: 'refresh-1' }),
      clientId: 'client-id',
      clientSecret: 'client-secret',
      code: 'auth-code',
      redirectUri: 'https://example.test/callback',
      nowMs: NOW,
    });
    assert.equal(exchanged.ok, true);
    if (exchanged.ok) assert.equal(exchanged.update.refreshToken, 'refresh-1');
    assert.equal(await revokeGoogleToken(async () => new Response(null, { status: 400 }), 'refresh-1'), true);
    assert.equal(
      await revokeGoogleToken(async () => {
        throw new Error('offline');
      }, 'refresh-1'),
      false,
    );
  });
});

describe('profile card', () => {
  it('maps connection status, the return query, and the Hebrew copy', () => {
    assert.equal(gcalCardState({ loading: true, loadError: false, notConfigured: false, status: null }).kind, 'loading');
    assert.equal(gcalCardState({ loading: false, loadError: true, notConfigured: false, status: null }).kind, 'load_error');
    assert.equal(
      gcalCardState({
        loading: false,
        loadError: false,
        notConfigured: false,
        status: { connected: false, google_email: null, connected_at: null },
      }).kind,
      'disconnected',
    );
    assert.equal(
      gcalCardState({
        loading: false,
        loadError: false,
        notConfigured: true,
        status: { connected: false, google_email: null, connected_at: null },
      }).kind,
      'not_configured',
    );
    const connected = gcalCardState({
      loading: false,
      loadError: false,
      notConfigured: false,
      status: { connected: true, google_email: 'pro@example.com', connected_at: '2026-06-01T00:00:00.000Z' },
    });
    assert.deepEqual(connected, {
      kind: 'connected',
      email: 'pro@example.com',
      connectedAt: '2026-06-01T00:00:00.000Z',
    });
    assert.equal(gcalQueryFeedback('connected'), 'connected');
    assert.equal(gcalQueryFeedback(['error']), 'error');
    assert.equal(gcalQueryFeedback('unconfigured'), 'unconfigured');
    assert.equal(gcalQueryFeedback('nope'), null);
    assert.equal(gcalBannerText('unconfigured'), GCAL_COPY.notConfigured);
    for (const text of Object.values(GCAL_COPY)) assert.equal(text.includes('/'), false);
    assert.equal(GCAL_COPY.connect, 'חיבור ליומן גוגל');
    assert.equal(GCAL_COPY.connected, 'מחובר');
    assert.equal(GCAL_COPY.disconnect, 'ניתוק יומן');
  });
});

describe('wiring and migration shape', () => {
  it('keeps one calendar module and calls sync only after the booking change is saved', () => {
    const src = readFileSync('src/lib/googleCalendar.ts', 'utf8');
    assert.equal(readFileSync('supabase/functions/google-calendar-auth/calendar.ts', 'utf8'), src);
    assert.equal(readFileSync('supabase/functions/google-calendar-sync/calendar.ts', 'utf8'), src);
    const api = readFileSync('src/lib/api.ts', 'utf8');
    assert.match(api, /rpc\('set_booking_status'[\s\S]*syncGoogleCalendarBooking/);
    assert.match(api, /rpc\('reschedule_booking'[\s\S]*syncGoogleCalendarBooking\(bookingId\)[\s\S]*syncGoogleCalendarBooking\(result\.booking_id\)/);
    const auth = readFileSync('supabase/functions/google-calendar-auth/index.ts', 'utf8');
    const sync = readFileSync('supabase/functions/google-calendar-sync/index.ts', 'utf8');
    assert.match(auth, /not_configured/);
    assert.match(auth, /redirect\('connected'/);
    assert.match(auth, /redirect\('error'/);
    assert.match(auth, /redirect\('unconfigured'/);
    assert.match(sync, /not_configured/);
    assert.match(sync, /runCalendarSync/);
    assert.doesNotMatch(auth, /console\.(log|error|info)\([^)\n]*refresh_token/);
    assert.doesNotMatch(sync, /console\.(log|error|info)\([^)\n]*(refresh_token|access_token|google_email)/);
    const files = readdirSync('supabase/migrations').filter((name) => /^\d+_google_calendar\.sql$/.test(name));
    assert.equal(files.length, 1);
    const sql = readFileSync(`supabase/migrations/${files[0]}`, 'utf8');
    assert.match(sql, /create table public\.tutor_google_calendar_tokens/);
    assert.match(sql, /google_calendar_event_id/);
    assert.match(sql, /enable row level security/);
    assert.match(sql, /revoke all on public\.tutor_google_calendar_tokens from public, anon, authenticated/);
    assert.doesNotMatch(sql, /grant\s+(select|insert|update|delete)[^;]*tutor_google_calendar_tokens/i);
    assert.doesNotMatch(sql, /drop policy|create policy|alter policy/i);
    assert.doesNotMatch(sql, /create or replace function public\.(set_booking_status|book_slot|reschedule_booking|delete_my_account)/);
  });
});

describe('student calendar', () => {
  it('lets a student connect only with a family membership and keeps the pro rule', () => {
    assert.equal(calendarAudience('student'), 'student');
    assert.equal(calendarAudience('tutor'), 'tutor');
    assert.equal(calendarAudience(undefined), 'tutor');
    assert.equal(calendarAudience(null), 'tutor');
    assert.equal(calendarAudience(['student']), 'tutor');
    assert.equal(mayConnectCalendar('student', { hasTutorRow: false, hasFamilyRow: true }), true);
    assert.equal(mayConnectCalendar('student', { hasTutorRow: false, hasFamilyRow: false }), false);
    assert.equal(mayConnectCalendar('student', { hasTutorRow: true, hasFamilyRow: false }), false);
    assert.equal(mayConnectCalendar('tutor', { hasTutorRow: true, hasFamilyRow: false }), true);
    assert.equal(mayConnectCalendar('tutor', { hasTutorRow: false, hasFamilyRow: true }), false);
    assert.deepEqual(calendarTables('tutor'), {
      tokens: 'tutor_google_calendar_tokens',
      states: 'tutor_google_oauth_states',
      key: 'tutor_id',
    });
    assert.deepEqual(calendarTables('student'), {
      tokens: 'student_google_calendar_tokens',
      states: 'student_google_oauth_states',
      key: 'user_id',
    });
  });

  it('sends a booking to the parents and the linked child, never a sibling', () => {
    const members = [
      { user_id: 'parent', role: 'parent', student_profile_id: null },
      { user_id: 'child-a', role: 'child', student_profile_id: 'profile-a' },
      { user_id: 'child-b', role: 'child', student_profile_id: 'profile-b' },
    ];
    assert.deepEqual(studentCalendarUserIds(members, 'profile-a'), ['parent', 'child-a']);
    assert.deepEqual(studentCalendarUserIds([], 'profile-a'), []);
  });

  it('adds a confirmed student booking with the pro name and the my lessons link', async () => {
    const calls: { url: string; method: string; body: { summary: string; description: string } }[] = [];
    const result = await runCalendarSync({
      booking: studentSyncBooking(booking({ eventId: 'tutorEvent1' }), 'דנה', null),
      tokens: tokens(),
      config: { clientId: 'client-id', clientSecret: 'client-secret' },
      nowMs: NOW,
      fetchImpl: async (input, init) => {
        calls.push({ url: String(input), method: init?.method ?? 'GET', body: JSON.parse(String(init?.body)) });
        return jsonResponse(200, { id: 'studentEvent1' });
      },
    });
    assert.equal(result.ok, true);
    assert.equal(result.eventId, 'studentEvent1');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, 'POST');
    assert.match(calls[0].url, /\/calendars\/primary\/events$/);
    assert.equal(calls[0].body.summary, 'אימון · דנה');
    assert.match(calls[0].body.description, /\/my-bookings$/);
    assert.equal(calls[0].body.description.includes('/dashboard'), false);
  });

  it('removes a cancelled or declined student booking by the student event, not the pro event', async () => {
    for (const status of ['cancelled', 'declined']) {
      const calls: { url: string; method: string }[] = [];
      const result = await runCalendarSync({
        booking: studentSyncBooking(booking({ status, eventId: 'tutorEvent1' }), 'דנה', 'studentEvent1'),
        tokens: tokens(),
        config: { clientId: 'client-id', clientSecret: 'client-secret' },
        nowMs: NOW,
        fetchImpl: async (input, init) => {
          calls.push({ url: String(input), method: init?.method ?? 'GET' });
          return new Response(null, { status: 204 });
        },
      });
      assert.equal(result.ok, true);
      assert.equal(result.clearEventId, true);
      assert.deepEqual(
        calls.map((call) => call.method),
        ['DELETE'],
      );
      assert.match(calls[0].url, /\/events\/studentEvent1$/);
    }
    const untouched = await runCalendarSync({
      booking: studentSyncBooking(booking({ status: 'cancelled', eventId: 'tutorEvent1' }), 'דנה', null),
      tokens: tokens(),
      config: { clientId: 'client-id', clientSecret: 'client-secret' },
      nowMs: NOW,
      fetchImpl: async () => {
        throw new Error('should not be called');
      },
    });
    assert.equal(untouched.skipped, 'no_event');
  });

  it('says a confirmed lesson is added, keeps the pro copy, and wires the audience through', () => {
    assert.equal(gcalBannerText('connected'), GCAL_COPY.bannerConnected);
    assert.equal(gcalBannerText('connected', 'tutor'), GCAL_COPY.bannerConnected);
    assert.equal(gcalBannerText('connected', 'student'), 'היומן חובר. כל שיעור שיאושר יתווסף אליו אוטומטית.');
    assert.equal(gcalBannerText('connected', 'student').includes('שתאשר'), false);
    assert.match(gcalBannerText('connected', 'student'), /אוטומטית/);
    assert.equal(gcalBannerText('unconfigured', 'student'), GCAL_COPY.notConfigured);
    const api = readFileSync('src/lib/api.ts', 'utf8');
    assert.match(api, /rpc\('book_slot'[\s\S]*booking_status === 'confirmed'[\s\S]*syncGoogleCalendarBooking\(result\.booking_id\)/);
    assert.match(api, /my_student_google_calendar_status/);
    const auth = readFileSync('supabase/functions/google-calendar-auth/index.ts', 'utf8');
    assert.match(auth, /mayConnectCalendar\(audience/);
    const sync = readFileSync('supabase/functions/google-calendar-sync/index.ts', 'utf8');
    assert.match(sync, /studentCalendarUserIds/);
    assert.doesNotMatch(sync, /console\.(log|error|info)\([^)\n]*(refresh_token|access_token|google_email|event_id)/);
    const files = readdirSync('supabase/migrations').filter((name) => /^\d+_student_google_calendar\.sql$/.test(name));
    assert.equal(files.length, 1);
    const sql = readFileSync(`supabase/migrations/${files[0]}`, 'utf8');
    for (const table of ['student_google_calendar_tokens', 'student_google_oauth_states', 'student_google_calendar_events']) {
      assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
      assert.match(sql, new RegExp(`revoke all on public\\.${table} from public, anon, authenticated`));
    }
    assert.doesNotMatch(sql, /grant\s+(select|insert|update|delete)/i);
    assert.doesNotMatch(sql, /drop |create policy|alter policy|create or replace|alter table public\.(bookings|tutors|profiles)/i);
  });
});
