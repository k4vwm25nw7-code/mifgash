// Disables one tutor alert by unsubscribe_token (GET, no JWT). Same neutral
// Hebrew page for a missing or unknown token.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { unsubscribePage } from './unsubscribe.ts';

const HTML_HEADERS = { 'Content-Type': 'text/html; charset=utf-8' };

Deno.serve(async (req) => {
  if (req.method !== 'GET') return new Response(null, { status: 405 });
  const url = new URL(req.url);
  const token = url.searchParams.get('token')?.trim();
  if (token) {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });
    await db.from('tutor_alerts').update({ active: false }).eq('unsubscribe_token', token).eq('active', true);
  }
  return new Response(unsubscribePage(), { status: 200, headers: HTML_HEADERS });
});