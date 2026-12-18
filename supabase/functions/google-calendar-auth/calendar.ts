// Google Calendar connect + sync rules. Import-free (no app or Deno imports) so
// node --test can load it. supabase/functions/google-calendar-auth/calendar.ts
// and supabase/functions/google-calendar-sync/calendar.ts are exact copies:
// a deploy bundles only that function directory.

export const GOOGLE_CALENDAR_SCOPE =
  'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email';

export const PROFILE_RETURN_ORIGIN = 'https://mifgash-il.pages.dev';
export const OAUTH_COOKIE = 'gcal_oauth';
export const STATE_TTL_MS = 10 * 60 * 1000;

const CLOCK_SKEW_MS = 30_000;
const TOKEN_SKEW_MS = 60_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NONCE_RE = /^[A-Za-z0-9_-]{16,128}$/;
const EVENT_ID_RE = /^[A-Za-z0-9_-]{1,1024}$/;

export const GCAL_COPY = {
  title: 'יומן גוגל',
  connect: 'חיבור ליומן גוגל',
  connected: 'מחובר',
  disconnect: 'ניתוק יומן',
  disconnectConfirm: 'לנתק את היומן? שיעורים שכבר ביומן נשארים שם, ושיעורים חדשים לא יתווספו.',
  disconnectYes: 'ניתוק',
  cancel: 'ביטול',
  bannerConnected: 'היומן חובר. כל שיעור שתאשר יתווסף אליו.',
  bannerConnectedStudent: 'היומן חובר. כל שיעור שיאושר יתווסף אליו אוטומטית.',
  bannerError: 'לא הצלחנו לחבר את היומן. נסו שוב.',
  notConfigured: 'חיבור היומן עדיין לא הוגדר. זה יתווסף בקרוב.',
  loadError: 'לא ניתן לטעון את חיבור היומן.',
  actionError: 'לא הצלחנו להתחיל את החיבור. נסו שוב.',
  disconnectError: 'לא ניתן לנתק את היומן. נסו שוב.',
  nativeOnly: 'חיבור היומן זמין באתר.',
} as const;

export type GcalBanner = 'connected' | 'error' | 'unconfigured';

// Whose calendar a connection is for. A request without an audience is a pro's
// (the original flow); a student sends audience=student.
export type CalendarAudience = 'tutor' | 'student';

export function calendarAudience(value: unknown): CalendarAudience {
  return value === 'student' ? 'student' : 'tutor';
}

// A pro needs a tutors row; a student needs a family membership (every student
// login has one).
export function mayConnectCalendar(
  audience: CalendarAudience,
  account: { hasTutorRow: boolean; hasFamilyRow: boolean },
): boolean {
  return audience === 'student' ? account.hasFamilyRow : account.hasTutorRow;
}

// The service-only tables and key column of each audience.
export function calendarTables(audience: CalendarAudience): {
  tokens: 'tutor_google_calendar_tokens' | 'student_google_calendar_tokens';
  states: 'tutor_google_oauth_states' | 'student_google_oauth_states';
  key: 'tutor_id' | 'user_id';
} {
  return audience === 'student'
    ? { tokens: 'student_google_calendar_tokens', states: 'student_google_oauth_states', key: 'user_id' }
    : { tokens: 'tutor_google_calendar_tokens', states: 'tutor_google_oauth_states', key: 'tutor_id' };
}

export type GoogleCalendarConfig = {
  clientId: string;
  clientSecret: string;
  stateSecret: string;
};

export type GoogleCalendarStatus = {
  connected: boolean;
  google_email: string | null;
  connected_at: string | null;
};

export type GcalCard =
  | { kind: 'loading' }
  | { kind: 'load_error' }
  | { kind: 'not_configured' }
  | { kind: 'disconnected' }
  | { kind: 'connected'; email: string; connectedAt: string | null };

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomNonce(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

async function hmac(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return bytesToBase64Url(new Uint8Array(sig));
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function googleCalendarConfig(env: {
  GOOGLE_CALENDAR_CLIENT_ID?: string;
  GOOGLE_CALENDAR_CLIENT_SECRET?: string;
  GOOGLE_CALENDAR_STATE_SECRET?: string;
}): GoogleCalendarConfig | null {
  const clientId = env.GOOGLE_CALENDAR_CLIENT_ID?.trim() ?? '';
  const clientSecret = env.GOOGLE_CALENDAR_CLIENT_SECRET?.trim() ?? '';
  const stateSecret = env.GOOGLE_CALENDAR_STATE_SECRET?.trim() ?? '';
  if (clientId.length < 8 || clientSecret.length < 8 || stateSecret.length < 16) return null;
  return { clientId, clientSecret, stateSecret };
}

export function googleRedirectUri(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/$/, '')}/functions/v1/google-calendar-auth`;
}

export function profileReturnUrl(kind: GcalBanner): string {
  return `${PROFILE_RETURN_ORIGIN}/profile?gcal=${kind}`;
}

export function bookingCalendarUrl(): string {
  return `${PROFILE_RETURN_ORIGIN}/dashboard`;
}

export function studentBookingCalendarUrl(): string {
  return `${PROFILE_RETURN_ORIGIN}/my-bookings`;
}

export function googleConsentUrl(args: { clientId: string; redirectUri: string; state: string }): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', args.clientId);
  url.searchParams.set('redirect_uri', args.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', GOOGLE_CALENDAR_SCOPE);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('state', args.state);
  return url.toString();
}

export async function signOAuthState(
  fields: { tutorId: string; exp: number; nonce?: string },
  secret: string,
): Promise<string | null> {
  if (secret.trim().length < 16) return null;
  if (!UUID_RE.test(fields.tutorId)) return null;
  if (!Number.isFinite(fields.exp)) return null;
  const nonce = fields.nonce ?? randomNonce();
  if (!NONCE_RE.test(nonce)) return null;
  const payload = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify({ tutorId: fields.tutorId, nonce, exp: fields.exp })),
  );
  const sig = await hmac(secret, payload);
  return `${payload}.${sig}`;
}

export async function verifyOAuthState(
  state: string,
  secret: string,
  nowMs: number,
): Promise<{ tutorId: string; nonce: string; exp: number } | null> {
  if (secret.trim().length < 16) return null;
  const dot = state.indexOf('.');
  if (dot <= 0 || dot !== state.lastIndexOf('.')) return null;
  const payload = state.slice(0, dot);
  const sig = state.slice(dot + 1);
  const expected = await hmac(secret, payload);
  if (!constantTimeEqual(sig, expected)) return null;
  let parsed: { tutorId?: unknown; nonce?: unknown; exp?: unknown };
  try {
    const bin = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (typeof parsed.tutorId !== 'string' || !UUID_RE.test(parsed.tutorId)) return null;
  if (typeof parsed.nonce !== 'string' || !NONCE_RE.test(parsed.nonce)) return null;
  if (typeof parsed.exp !== 'number' || !Number.isFinite(parsed.exp)) return null;
  if (parsed.exp + CLOCK_SKEW_MS < nowMs) return null;
  if (parsed.exp - nowMs > STATE_TTL_MS + CLOCK_SKEW_MS) return null;
  return { tutorId: parsed.tutorId, nonce: parsed.nonce, exp: parsed.exp };
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

export function gcalQueryFeedback(value: string | string[] | undefined): GcalBanner | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === 'connected' || raw === 'error' || raw === 'unconfigured') return raw;
  return null;
}

export function gcalBannerText(kind: GcalBanner, audience: CalendarAudience = 'tutor'): string {
  if (kind === 'connected') return audience === 'student' ? GCAL_COPY.bannerConnectedStudent : GCAL_COPY.bannerConnected;
  if (kind === 'unconfigured') return GCAL_COPY.notConfigured;
  return GCAL_COPY.bannerError;
}

export function gcalCardState(input: {
  loading: boolean;
  loadError: boolean;
  notConfigured: boolean;
  status: GoogleCalendarStatus | null;
}): GcalCard {
  if (input.loading) return { kind: 'loading' };
  if (input.loadError || !input.status) return { kind: 'load_error' };
  if (input.status.connected) {
    return {
      kind: 'connected',
      email: input.status.google_email?.trim() || '',
      connectedAt: input.status.connected_at,
    };
  }
  if (input.notConfigured) return { kind: 'not_configured' };
  return { kind: 'disconnected' };
}

export function shouldSyncBookingStatus(status: string): boolean {
  return status === 'confirmed' || status === 'cancelled' || status === 'declined';
}

export function jerusalemDateTime(iso: string): string | null {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jerusalem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  let hour = pick('hour');
  if (hour === '24') hour = '00';
  const day = `${pick('year')}-${pick('month')}-${pick('day')}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}$/.test(hour)) return null;
  return `${day}T${hour}:${pick('minute')}:${pick('second')}`;
}

export function lessonSummary(lessonName: string, studentName: string): string {
  const lesson = lessonName.trim() || 'שיעור';
  const student = studentName.trim();
  const summary = student ? `${lesson} · ${student}` : lesson;
  return summary.length <= 200 ? summary : summary.slice(0, 200);
}

export function lessonLocation(input: {
  online: boolean;
  inPerson: boolean;
  atHome: boolean;
  regions: string[];
}): string {
  const notes: string[] = [];
  if (input.online) notes.push('אונליין');
  if (input.atHome) notes.push('בבית הלקוח');
  if (input.inPerson) {
    const place = input.regions.map((region) => region.trim()).filter(Boolean).join(', ');
    notes.push(place || 'אצל בעל המקצוע');
  }
  return notes.join(' · ') || 'שיעור';
}

export type CalendarEventBody = {
  summary: string;
  description: string;
  location: string;
  start: { dateTime: string; timeZone: 'Asia/Jerusalem' };
  end: { dateTime: string; timeZone: 'Asia/Jerusalem' };
  extendedProperties?: { private: { booking_id: string } };
};

export function buildCalendarEvent(input: {
  lessonName: string;
  studentName: string;
  startsAt: string;
  endsAt: string;
  online: boolean;
  inPerson: boolean;
  atHome: boolean;
  regions: string[];
  bookingUrl: string;
  bookingId?: string;
}): CalendarEventBody | null {
  const start = jerusalemDateTime(input.startsAt);
  const end = jerusalemDateTime(input.endsAt);
  if (!start || !end || start >= end) return null;
  const location = lessonLocation(input);
  const event: CalendarEventBody = {
    summary: lessonSummary(input.lessonName, input.studentName),
    description: ['שיעור ב-Comen', location, input.bookingUrl].filter(Boolean).join('\n'),
    location,
    start: { dateTime: start, timeZone: 'Asia/Jerusalem' },
    end: { dateTime: end, timeZone: 'Asia/Jerusalem' },
  };
  if (input.bookingId) event.extendedProperties = { private: { booking_id: input.bookingId } };
  return event;
}

export function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export function safeEventId(id: string | null | undefined): string | null {
  if (!id || !EVENT_ID_RE.test(id)) return null;
  return id;
}

export function safeCalendarId(id: string | null | undefined): string {
  if (!id || id.length > 256 || id.includes('/')) return 'primary';
  return id;
}

export function accessTokenUsable(expiresAt: string | null, nowMs: number): boolean {
  if (!expiresAt) return false;
  const at = Date.parse(expiresAt);
  if (Number.isNaN(at)) return false;
  return at - nowMs > TOKEN_SKEW_MS;
}

export type StoredTokens = {
  refreshToken: string;
  accessToken: string | null;
  accessTokenExpiresAt: string | null;
  calendarId: string;
};

export type TokenUpdate = {
  accessToken: string;
  expiresAt: string;
  refreshToken: string | null;
};

export type SyncBooking = {
  status: string;
  eventId: string | null;
  lessonName: string;
  studentName: string;
  startsAt: string;
  endsAt: string;
  online: boolean;
  inPerson: boolean;
  atHome: boolean;
  regions: string[];
  bookingUrl: string;
  bookingId?: string;
};

// The student logins whose calendars get a booking: every parent of the
// family and a child login linked to the booking's profile, never a sibling.
export function studentCalendarUserIds(
  members: { user_id: string; role: string; student_profile_id: string | null }[],
  studentProfileId: string,
): string[] {
  const ids = new Set<string>();
  for (const m of members) {
    if (m.role === 'parent' || (m.role === 'child' && m.student_profile_id === studentProfileId)) ids.add(m.user_id);
  }
  return [...ids];
}

// The student's copy of a booking: the title names the pro instead of the
// student, the link opens my lessons, and the event id is the student's own.
export function studentSyncBooking(booking: SyncBooking, tutorName: string, eventId: string | null): SyncBooking {
  return { ...booking, studentName: tutorName, eventId, bookingUrl: studentBookingCalendarUrl() };
}

export type SyncPlan =
  | { action: 'skip'; reason: 'not_connected' | 'no_event' }
  | { action: 'upsert'; eventId: string | null }
  | { action: 'delete'; eventId: string };

export function planCalendarSync(status: string, eventId: string | null, connected: boolean): SyncPlan {
  if (!connected) return { action: 'skip', reason: 'not_connected' };
  if (status === 'confirmed') return { action: 'upsert', eventId: safeEventId(eventId) };
  if ((status === 'cancelled' || status === 'declined') && safeEventId(eventId)) {
    return { action: 'delete', eventId: safeEventId(eventId)! };
  }
  return { action: 'skip', reason: 'no_event' };
}

export type SyncOutcome = {
  ok: boolean;
  skipped?: 'not_connected' | 'no_event';
  eventId: string | null;
  clearEventId: boolean;
  tokenUpdate: TokenUpdate | null;
};

function outcome(partial: {
  ok: boolean;
  skipped?: SyncOutcome['skipped'];
  eventId: string | null;
  clearEventId?: boolean;
  tokenUpdate?: TokenUpdate | null;
}): SyncOutcome {
  return {
    ok: partial.ok,
    skipped: partial.skipped,
    eventId: partial.eventId,
    clearEventId: partial.clearEventId === true,
    tokenUpdate: partial.tokenUpdate ?? null,
  };
}

async function readEventId(res: Response): Promise<string | null> {
  try {
    const body = (await res.json()) as { id?: unknown };
    return typeof body.id === 'string' ? safeEventId(body.id) : null;
  } catch {
    return null;
  }
}

export async function refreshAccessToken(args: {
  fetchImpl: typeof fetch;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  nowMs: number;
}): Promise<{ ok: true; update: TokenUpdate } | { ok: false }> {
  let res: Response;
  try {
    res = await args.fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: args.clientId,
        client_secret: args.clientSecret,
        refresh_token: args.refreshToken,
        grant_type: 'refresh_token',
      }),
    });
  } catch {
    return { ok: false };
  }
  if (!res.ok) return { ok: false };
  let body: { access_token?: unknown; expires_in?: unknown; refresh_token?: unknown };
  try {
    body = await res.json();
  } catch {
    return { ok: false };
  }
  if (typeof body.access_token !== 'string' || body.access_token.length < 8) return { ok: false };
  if (typeof body.expires_in !== 'number' || !Number.isFinite(body.expires_in) || body.expires_in <= 0) return { ok: false };
  return {
    ok: true,
    update: {
      accessToken: body.access_token,
      expiresAt: new Date(args.nowMs + body.expires_in * 1000).toISOString(),
      refreshToken: typeof body.refresh_token === 'string' && body.refresh_token ? body.refresh_token : null,
    },
  };
}

export async function exchangeAuthCode(args: {
  fetchImpl: typeof fetch;
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
  nowMs: number;
}): Promise<{ ok: true; update: TokenUpdate } | { ok: false }> {
  let res: Response;
  try {
    res = await args.fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: args.code,
        client_id: args.clientId,
        client_secret: args.clientSecret,
        redirect_uri: args.redirectUri,
        grant_type: 'authorization_code',
      }),
    });
  } catch {
    return { ok: false };
  }
  if (!res.ok) return { ok: false };
  let body: { access_token?: unknown; expires_in?: unknown; refresh_token?: unknown };
  try {
    body = await res.json();
  } catch {
    return { ok: false };
  }
  if (typeof body.access_token !== 'string' || body.access_token.length < 8) return { ok: false };
  if (typeof body.expires_in !== 'number' || !Number.isFinite(body.expires_in) || body.expires_in <= 0) return { ok: false };
  const refreshToken = typeof body.refresh_token === 'string' && body.refresh_token ? body.refresh_token : null;
  return {
    ok: true,
    update: {
      accessToken: body.access_token,
      expiresAt: new Date(args.nowMs + body.expires_in * 1000).toISOString(),
      refreshToken,
    },
  };
}

export async function googleAccountEmail(fetchImpl: typeof fetch, accessToken: string): Promise<string | null> {
  try {
    const res = await fetchImpl('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { email?: unknown };
    if (typeof body.email !== 'string') return null;
    const email = body.email.trim();
    if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return null;
    return email;
  } catch {
    return null;
  }
}

export async function revokeGoogleToken(fetchImpl: typeof fetch, token: string): Promise<boolean> {
  try {
    const res = await fetchImpl(REVOKE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }),
    });
    return res.ok || res.status === 400;
  } catch {
    return false;
  }
}

function eventsUrl(calendarId: string, eventId?: string): string {
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
  return eventId ? `${base}/${encodeURIComponent(eventId)}` : base;
}

async function ensureAccess(
  tokens: StoredTokens,
  config: { clientId: string; clientSecret: string },
  nowMs: number,
  fetchImpl: typeof fetch,
): Promise<{ accessToken: string; tokenUpdate: TokenUpdate | null } | null> {
  if (tokens.accessToken && accessTokenUsable(tokens.accessTokenExpiresAt, nowMs)) {
    return { accessToken: tokens.accessToken, tokenUpdate: null };
  }
  const refreshed = await refreshAccessToken({
    fetchImpl,
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    refreshToken: tokens.refreshToken,
    nowMs,
  });
  if (!refreshed.ok) return null;
  return { accessToken: refreshed.update.accessToken, tokenUpdate: refreshed.update };
}

export async function runCalendarSync(args: {
  booking: SyncBooking;
  tokens: StoredTokens | null;
  config: { clientId: string; clientSecret: string };
  nowMs: number;
  fetchImpl: typeof fetch;
}): Promise<SyncOutcome> {
  const plan = planCalendarSync(args.booking.status, args.booking.eventId, args.tokens !== null);
  if (plan.action === 'skip') {
    return outcome({ ok: true, skipped: plan.reason, eventId: args.booking.eventId });
  }
  if (!args.tokens) return outcome({ ok: true, skipped: 'not_connected', eventId: args.booking.eventId });
  let access: { accessToken: string; tokenUpdate: TokenUpdate | null } | null;
  try {
    access = await ensureAccess(args.tokens, args.config, args.nowMs, args.fetchImpl);
  } catch {
    return outcome({ ok: false, eventId: args.booking.eventId });
  }
  if (!access) return outcome({ ok: false, eventId: args.booking.eventId });
  const calendarId = safeCalendarId(args.tokens.calendarId);
  let refreshedOn401 = false;
  const send = async (url: string, method: string, body?: string): Promise<Response> => {
    const res = await args.fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${access!.accessToken}`,
        'Content-Type': 'application/json',
      },
      body,
    });
    if (res.status !== 401 || refreshedOn401) return res;
    refreshedOn401 = true;
    const again = await refreshAccessToken({
      fetchImpl: args.fetchImpl,
      clientId: args.config.clientId,
      clientSecret: args.config.clientSecret,
      refreshToken: args.tokens!.refreshToken,
      nowMs: args.nowMs,
    });
    if (!again.ok) return res;
    access = { accessToken: again.update.accessToken, tokenUpdate: again.update };
    return send(url, method, body);
  };
  try {
    if (plan.action === 'delete') {
      const res = await send(eventsUrl(calendarId, plan.eventId), 'DELETE');
      if (res.status === 204 || res.status === 200 || res.status === 404 || res.status === 410) {
        return outcome({ ok: true, eventId: null, clearEventId: true, tokenUpdate: access.tokenUpdate });
      }
      return outcome({ ok: false, eventId: args.booking.eventId, tokenUpdate: access.tokenUpdate });
    }
    const event = buildCalendarEvent(args.booking);
    if (!event) return outcome({ ok: false, eventId: args.booking.eventId, tokenUpdate: access.tokenUpdate });
    const body = JSON.stringify(event);
    if (plan.eventId) {
      const patched = await send(eventsUrl(calendarId, plan.eventId), 'PATCH', body);
      if (patched.ok) {
        const id = (await readEventId(patched)) ?? plan.eventId;
        return outcome({ ok: true, eventId: id, tokenUpdate: access.tokenUpdate });
      }
      if (patched.status !== 404 && patched.status !== 410) {
        return outcome({ ok: false, eventId: args.booking.eventId, tokenUpdate: access.tokenUpdate });
      }
    }
    const created = await send(eventsUrl(calendarId), 'POST', body);
    if (!created.ok) return outcome({ ok: false, eventId: args.booking.eventId, tokenUpdate: access.tokenUpdate });
    const id = await readEventId(created);
    if (!id) return outcome({ ok: false, eventId: args.booking.eventId, tokenUpdate: access.tokenUpdate });
    return outcome({ ok: true, eventId: id, tokenUpdate: access.tokenUpdate });
  } catch {
    return outcome({ ok: false, eventId: args.booking.eventId, tokenUpdate: access.tokenUpdate });
  }
}
