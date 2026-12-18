// Supabase Edge Function (Deno): the /contact form. Saves each message in
// contact_messages (service role) and mails it as plain text to CONTACT_TO
// through Gmail SMTP on port 465 (SMTP_USER / SMTP_PASS, like
// send-tutor-notices). Deployed with --no-verify-jwt: signed-out users send
// too; a valid user token links the row to the account.
// Logs are fixed strings: never the body, the IP, its hash or an address.
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

import { contactBody, contactBodyHtml, contactSubject, MIN_FILL_MS, rateLimitKey, validateContact } from './contact.ts';

const MAX_BODY_BYTES = 8 * 1024;
const RATE_LIMIT = 5;
const HOUR_MS = 3600 * 1000;
const ALLOWED_ORIGIN = 'https://mifgash-il.pages.dev';
const LOCALHOST = /^http:\/\/localhost(:\d+)?$/;

// No Origin: the native app (and server-side callers).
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

async function sha256hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const allowed = originAllowed(origin);
  const headers = corsHeaders(allowed ? origin : null);
  const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers });

  if (!allowed) return reply(403, { error: 'forbidden' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return reply(415, { error: 'unsupported_media_type' });
  }
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return reply(413, { error: 'too_large' });
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return reply(413, { error: 'too_large' });

  let input: Record<string, unknown>;
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
    input = parsed;
  } catch {
    return reply(400, { error: 'bad_request' });
  }

  // Honeypot: look successful, keep and send nothing.
  if (typeof input.website === 'string' && input.website !== '') return reply(200, { ok: true, delivered: true });
  const elapsed = input.elapsedMs;
  if (typeof elapsed !== 'number' || !Number.isFinite(elapsed) || elapsed < MIN_FILL_MS) {
    return reply(400, { error: 'too_fast' });
  }
  const checked = validateContact(input);
  if (!checked.ok) return reply(400, { error: checked.error });
  const { category, message, replyEmail } = checked.value;

  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const db = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey, { auth: { persistSession: false } });

  // A verified token links the row to the account and, without a trusted IP,
  // gives the caller its own rate-limit bucket.
  let userId: string | null = null;
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (token && token !== Deno.env.get('SUPABASE_ANON_KEY')) {
    try {
      const { data, error } = await db.auth.getUser(token);
      if (!error) userId = data.user?.id ?? null;
    } catch {
      userId = null;
    }
  }

  const ip = rateLimitKey(req.headers, userId);
  // No trusted IP and no verified user: do not save, and do not share a bucket.
  if (!ip) return reply(429, { error: 'rate_limited' });
  const salt = Deno.env.get('IP_HASH_SALT') || (await sha256hex(`contact-ip:${serviceKey}`));
  const ipHash = await sha256hex(salt + ip);

  const { count, error: countError } = await db
    .from('contact_messages')
    .select('id', { count: 'exact', head: true })
    .eq('ip_hash', ipHash)
    .gte('created_at', new Date(Date.now() - HOUR_MS).toISOString());
  if (countError) {
    console.error('contact: rate check failed', countError.code);
    return reply(500, { error: 'server' });
  }
  if ((count ?? 0) >= RATE_LIMIT) return reply(429, { error: 'rate_limited' });

  const { data: row, error: insertError } = await db
    .from('contact_messages')
    .insert({
      category,
      message,
      reply_email: replyEmail || null,
      user_id: userId,
      ip_hash: ipHash,
      claimed_at: new Date().toISOString(),
    })
    .select('id')
    .single();
  if (insertError) {
    console.error('contact: insert failed', insertError.code);
    return reply(500, { error: 'server' });
  }

  // The message is saved; a mail failure still answers 200 and leaves sent_at null.
  const user = Deno.env.get('SMTP_USER');
  const pass = Deno.env.get('SMTP_PASS');
  const to = Deno.env.get('CONTACT_TO');
  if (!user || !pass || !to) {
    console.error('contact: mail not configured');
    await db.from('contact_messages').update({ claimed_at: null, attempts: 1 }).eq('id', row.id);
    return reply(200, { ok: true, delivered: false });
  }
  try {
    const transport = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } });
    const signedIn = userId !== null;
    await transport.sendMail({
      from: `Comen <${user}>`,
      to,
      subject: contactSubject(category),
      text: contactBody({ category, message, replyEmail, signedIn }),
      html: contactBodyHtml({ category, message, replyEmail, signedIn }),
      ...(replyEmail ? { replyTo: replyEmail } : {}),
    });
  } catch {
    console.error('contact: send failed');
    await db.from('contact_messages').update({ claimed_at: null, attempts: 1 }).eq('id', row.id);
    return reply(200, { ok: true, delivered: false });
  }
  const { error: sentError } = await db
    .from('contact_messages')
    .update({ sent_at: new Date().toISOString() })
    .eq('id', row.id);
  if (sentError) console.error('contact: sent_at update failed', sentError.code);
  return reply(200, { ok: true, delivered: true });
});
