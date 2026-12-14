// Tutor-alert unsubscribe: GET redirects to the app confirm page; POST disables by token (no JWT).
import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  isOneClickPost,
  resolvePostToken,
  tokenFromSearchParams,
  unsubscribeRedirectUrl,
} from './unsubscribe.ts';

const ALLOWED_ORIGIN = 'https://k4vwm25nw7-code.github.io';
const LOCALHOST = /^http:\/\/localhost(:\d+)?$/;

function originAllowed(origin: string | null): boolean {
  return origin === null || origin === ALLOWED_ORIGIN || LOCALHOST.test(origin ?? '');
}

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    Vary: 'Origin',
  };
}

async function disableByToken(token: string): Promise<boolean> {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { error } = await db
    .from('tutor_alerts')
    .update({ active: false })
    .eq('unsubscribe_token', token)
    .eq('active', true);
  return !error;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  if (req.method === 'GET') {
    const token = tokenFromSearchParams(url.searchParams);
    return new Response(null, {
      status: 302,
      headers: { Location: unsubscribeRedirectUrl(token) },
    });
  }

  if (req.method === 'OPTIONS') {
    const origin = req.headers.get('origin');
    const allowed = originAllowed(origin);
    const headers = corsHeaders(allowed ? origin : null);
    if (!allowed) return Response.json({ error: 'forbidden' }, { status: 403, headers });
    return new Response(null, { status: 204, headers });
  }
  if (req.method !== 'POST') return new Response(null, { status: 405 });

  const contentType = req.headers.get('content-type') ?? '';
  const bodyText = await req.text();
  const oneClick = isOneClickPost(contentType, bodyText);
  const origin = req.headers.get('origin');
  const allowed = oneClick || originAllowed(origin);
  const headers = corsHeaders(allowed ? origin : null);
  const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers });

  if (!allowed) return json(403, { error: 'forbidden' });

  const token = resolvePostToken(url, contentType, bodyText);
  if (token) {
    const ok = await disableByToken(token);
    if (!ok) return json(500, { error: 'server' });
  }
  return json(200, { ok: true });
});