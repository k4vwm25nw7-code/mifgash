// Google Calendar OAuth for pros and students. Deployed with --no-verify-jwt: Google's
// browser redirect cannot send a user JWT. POST checks the session itself.
// GET is the consent callback. Tokens are written with the service role.
// Logs are fixed strings: never a token, a code, a state, or an email.
import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  OAUTH_COOKIE,
  STATE_TTL_MS,
  calendarAudience,
  calendarTables,
  constantTimeEqual,
  exchangeAuthCode,
  googleAccountEmail,
  googleCalendarConfig,
  googleConsentUrl,
  googleRedirectUri,
  mayConnectCalendar,
  profileReturnUrl,
  readCookie,
  revokeGoogleToken,
  signOAuthState,
  verifyOAuthState,
  type CalendarAudience,
  type GcalBanner,
} from './calendar.ts';

const MAX_BODY_BYTES = 8 * 1024;
const ALLOWED_ORIGIN = 'https://mifgash-il.pages.dev';
const LOCALHOST = /^http:\/\/localhost(:\d+)?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function originAllowed(origin: string | null): boolean {
  return origin === null || origin === ALLOWED_ORIGIN || LOCALHOST.test(origin);
}

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    Vary: 'Origin',
  };
}

function cookieHeader(value: string, maxAge: number): string {
  const base = `${OAUTH_COOKIE}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/functions/v1/google-calendar-auth`;
  return maxAge > 0 ? `${base}; Max-Age=${maxAge}` : `${base}; Max-Age=0`;
}

function redirect(kind: GcalBanner, extra?: Record<string, string>): Response {
  const headers: Record<string, string> = { Location: profileReturnUrl(kind), ...(extra ?? {}) };
  return new Response(null, { status: 302, headers });
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  if (req.method !== 'GET' && !originAllowed(origin)) {
    return Response.json({ error: 'forbidden' }, { status: 403 });
  }
  const headers = corsHeaders(originAllowed(origin) ? origin : null);
  const json = (status: number, body: Record<string, unknown>, extra?: Record<string, string>) =>
    Response.json(body, { status, headers: { ...headers, ...(extra ?? {}) } });

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) return json(500, { error: 'server' });
  const config = googleCalendarConfig({
    GOOGLE_CALENDAR_CLIENT_ID: Deno.env.get('GOOGLE_CALENDAR_CLIENT_ID'),
    GOOGLE_CALENDAR_CLIENT_SECRET: Deno.env.get('GOOGLE_CALENDAR_CLIENT_SECRET'),
    GOOGLE_CALENDAR_STATE_SECRET: Deno.env.get('GOOGLE_CALENDAR_STATE_SECRET'),
  });
  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  if (req.method === 'GET') {
    if (!config) return redirect('unconfigured');
    const url = new URL(req.url);
    if (url.searchParams.get('error')) return redirect('error', { 'Set-Cookie': cookieHeader('', 0) });
    const code = url.searchParams.get('code') ?? '';
    const state = url.searchParams.get('state') ?? '';
    if (code.length < 8 || code.length > 2048 || state.length < 16 || state.length > 4096) {
      return redirect('error', { 'Set-Cookie': cookieHeader('', 0) });
    }
    const cookie = readCookie(req.headers.get('cookie'), OAUTH_COOKIE);
    if (!cookie || !constantTimeEqual(cookie, state)) return redirect('error');
    const verified = await verifyOAuthState(state, config.stateSecret, Date.now());
    if (!verified) return redirect('error', { 'Set-Cookie': cookieHeader('', 0) });
    // The nonce row says whose connection this is: a pro's, else a student's.
    let audience: CalendarAudience | null = null;
    for (const candidate of ['tutor', 'student'] as const) {
      const states = calendarTables(candidate);
      const { data: consumed, error: consumeError } = await db
        .from(states.states)
        .delete()
        .eq('nonce', verified.nonce)
        .eq(states.key, verified.tutorId)
        .gt('expires_at', new Date().toISOString())
        .select('nonce');
      if (consumeError) return redirect('error', { 'Set-Cookie': cookieHeader('', 0) });
      if (consumed?.length) {
        audience = candidate;
        break;
      }
    }
    if (!audience) return redirect('error', { 'Set-Cookie': cookieHeader('', 0) });
    const tables = calendarTables(audience);
    const exchanged = await exchangeAuthCode({
      fetchImpl: fetch,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      code,
      redirectUri: googleRedirectUri(supabaseUrl),
      nowMs: Date.now(),
    });
    if (!exchanged.ok) {
      console.error('google-calendar-auth: token exchange failed');
      return redirect('error', { 'Set-Cookie': cookieHeader('', 0) });
    }
    let refreshToken = exchanged.update.refreshToken;
    if (!refreshToken) {
      const existing = await db
        .from(tables.tokens)
        .select('refresh_token')
        .eq(tables.key, verified.tutorId)
        .maybeSingle();
      refreshToken = existing.data?.refresh_token ?? null;
    }
    if (!refreshToken) {
      console.error('google-calendar-auth: token exchange failed');
      return redirect('error', { 'Set-Cookie': cookieHeader('', 0) });
    }
    const email = await googleAccountEmail(fetch, exchanged.update.accessToken);
    const { error: saveError } = await db.from(tables.tokens).upsert({
      [tables.key]: verified.tutorId,
      refresh_token: refreshToken,
      access_token: exchanged.update.accessToken,
      access_token_expires_at: exchanged.update.expiresAt,
      calendar_id: 'primary',
      google_email: email,
      connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    if (saveError) {
      console.error('google-calendar-auth: save failed');
      return redirect('error', { 'Set-Cookie': cookieHeader('', 0) });
    }
    return redirect('connected', { 'Set-Cookie': cookieHeader('', 0) });
  }

  if (req.method !== 'POST' && req.method !== 'DELETE') return json(405, { error: 'method_not_allowed' });

  const contentType = (req.headers.get('content-type') ?? '').toLowerCase();
  const formPost = req.method === 'POST' && contentType.includes('application/x-www-form-urlencoded');
  const length = Number(req.headers.get('content-length') ?? 0);
  if (length > MAX_BODY_BYTES) return formPost ? redirect('error') : json(413, { error: 'too_large' });
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return formPost ? redirect('error') : json(413, { error: 'too_large' });
  }

  let action = req.method === 'DELETE' ? 'disconnect' : '';
  let audience: CalendarAudience = 'tutor';
  let accessToken = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (formPost) {
    const params = new URLSearchParams(text);
    action = params.get('action') ?? '';
    audience = calendarAudience(params.get('audience'));
    accessToken = params.get('access_token') ?? '';
  } else if (text) {
    try {
      const parsed = JSON.parse(text) as { action?: unknown; audience?: unknown };
      if (typeof parsed.action === 'string') action = parsed.action;
      audience = calendarAudience(parsed.audience);
    } catch {
      return json(400, { error: 'bad_request' });
    }
  }
  if (accessToken === anonKey) accessToken = '';
  if (!accessToken) return formPost ? redirect('error') : json(401, { error: 'unauthorized' });

  const { data: userData, error: userError } = await db.auth.getUser(accessToken);
  const userId = !userError ? userData.user?.id ?? null : null;
  if (!userId || !UUID_RE.test(userId)) return formPost ? redirect('error') : json(401, { error: 'unauthorized' });
  const [tutor, member] = await Promise.all([
    db.from('tutors').select('id').eq('id', userId).maybeSingle(),
    db.from('family_members').select('user_id').eq('user_id', userId).maybeSingle(),
  ]);
  const allowed =
    !tutor.error &&
    !member.error &&
    mayConnectCalendar(audience, { hasTutorRow: tutor.data !== null, hasFamilyRow: member.data !== null });
  if (!allowed) return formPost ? redirect('error') : json(403, { error: 'forbidden' });
  const tables = calendarTables(audience);

  if (action === 'disconnect') {
    const { data: row } = await db
      .from(tables.tokens)
      .select('refresh_token')
      .eq(tables.key, userId)
      .maybeSingle();
    if (row?.refresh_token) {
      const revoked = await revokeGoogleToken(fetch, row.refresh_token);
      if (!revoked) console.error('google-calendar-auth: revoke failed');
    }
    const { error: deleteError } = await db.from(tables.tokens).delete().eq(tables.key, userId);
    if (deleteError) {
      console.error('google-calendar-auth: disconnect failed');
      return json(500, { error: 'server' });
    }
    return json(200, { ok: true });
  }

  if (action !== 'start') return formPost ? redirect('error') : json(400, { error: 'bad_request' });
  if (!config) return formPost ? redirect('unconfigured') : json(503, { error: 'not_configured' });

  const exp = Date.now() + STATE_TTL_MS;
  const state = await signOAuthState({ tutorId: userId, exp }, config.stateSecret);
  const verified = state ? await verifyOAuthState(state, config.stateSecret, Date.now()) : null;
  if (!state || !verified) return formPost ? redirect('error') : json(500, { error: 'server' });
  await db.from(tables.states).delete().lt('expires_at', new Date().toISOString());
  const { error: nonceError } = await db.from(tables.states).insert({
    nonce: verified.nonce,
    [tables.key]: userId,
    expires_at: new Date(exp).toISOString(),
  });
  if (nonceError) {
    console.error('google-calendar-auth: state save failed');
    return formPost ? redirect('error') : json(500, { error: 'server' });
  }
  const url = googleConsentUrl({
    clientId: config.clientId,
    redirectUri: googleRedirectUri(supabaseUrl),
    state,
  });
  const setCookie = cookieHeader(state, Math.floor(STATE_TTL_MS / 1000));
  // A document on this host, not a cross-site 302, so the browser keeps the
  // first-party OAuth cookie that the callback checks.
  if (formPost) return htmlRedirect(url, setCookie);
  return json(200, { url }, { 'Set-Cookie': setCookie });
});

function htmlRedirect(url: string, setCookie: string): Response {
  const href = url.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const body = `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${href}"><title>Comen</title><p><a href="${href}">ממשיכים לחיבור היומן…</a></p><script>location.replace(${JSON.stringify(url)})</script>`;
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'",
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Set-Cookie': setCookie,
    },
  });
}
