// Supabase Edge Function (Deno): sends lesson reminder pushes through the free
// Expo push service. Scheduled every 30 minutes (migration 0016). It does nothing unless
// NOTIFY_PUSH_ENABLED is 'true' and the x-cron-secret header equals CRON_SECRET.
// Leave the secret unset until an APNs key exists. Do not redeploy this file
// over the copy that still reads PUSH_SENDER_ENABLED until that key is in place.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { cronSecretMatches } from '../cronSecret.ts';

import {
  buildMessages,
  chunk,
  MAX_LOOKAHEAD_HOURS,
  pushSendingEnabled,
  selectDue,
  type FamilyMember,
  type PushMessage,
  type ReminderBooking,
} from './reminders.ts';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

type ExpoTicket = { status: 'ok' | 'error'; details?: { error?: string } };

async function sendChunk(messages: PushMessage[]): Promise<ExpoTicket[]> {
  const res = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(messages),
  });
  if (!res.ok) throw new Error(`expo push ${res.status}`);
  const json = await res.json();
  return json.data ?? [];
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!(await cronSecretMatches(req.headers.get('x-cron-secret'), secret))) return new Response(null, { status: 403 });
  if (!pushSendingEnabled(Deno.env.get('NOTIFY_PUSH_ENABLED'))) return new Response(null, { status: 204 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const now = new Date();
  const until = new Date(now.getTime() + MAX_LOOKAHEAD_HOURS * 3600 * 1000);

  const { data: rows, error } = await db
    .from('bookings')
    .select('id, tutor_id, starts_at, student_profile_id, student_name, student_profiles(family_id), tutors(display_name)')
    .eq('status', 'confirmed')
    .not('student_profile_id', 'is', null)
    .not('tutor_id', 'is', null)
    .gt('starts_at', now.toISOString())
    .lt('starts_at', until.toISOString());
  if (error) {
    console.error('send-lesson-reminders: bookings failed', error.code);
    return new Response(null, { status: 500 });
  }

  const bookings: ReminderBooking[] = (rows ?? []).map((r) => ({
    id: r.id,
    tutor_id: r.tutor_id,
    starts_at: r.starts_at,
    student_profile_id: r.student_profile_id,
    // deno-lint-ignore no-explicit-any
    family_id: (r.student_profiles as any)?.family_id ?? '',
    student_name: r.student_name,
    // deno-lint-ignore no-explicit-any
    tutor_name: (r.tutors as any)?.display_name ?? '',
  }));
  if (bookings.length === 0) return Response.json({ sent: 0 });

  const { data: sent, error: sentError } = await db
    .from('lesson_reminders_sent')
    .select('booking_id, kind')
    .in('booking_id', bookings.map((b) => b.id));
  if (sentError) {
    console.error('send-lesson-reminders: sent lookup failed', sentError.code);
    return new Response(null, { status: 500 });
  }

  const due = selectDue(bookings, sent ?? [], now);
  if (due.length === 0) return Response.json({ sent: 0 });

  const { data: memberRows, error: memberError } = await db
    .from('family_members')
    .select('user_id, family_id, role, student_profile_id')
    .in('family_id', [...new Set(due.map(({ booking }) => booking.family_id))]);
  if (memberError) {
    console.error('send-lesson-reminders: members failed', memberError.code);
    return new Response(null, { status: 500 });
  }
  const members: FamilyMember[] = memberRows ?? [];

  const userIds = [
    ...new Set([...due.map(({ booking }) => booking.tutor_id), ...members.map((m) => m.user_id)]),
  ];
  const { data: tokens, error: tokenError } = await db
    .from('push_tokens')
    .select('token, user_id')
    .in('user_id', userIds);
  if (tokenError) {
    console.error('send-lesson-reminders: tokens failed', tokenError.code);
    return new Response(null, { status: 500 });
  }
  const tokensByUser = new Map<string, string[]>();
  for (const t of tokens ?? []) tokensByUser.set(t.user_id, [...(tokensByUser.get(t.user_id) ?? []), t.token]);

  // Claim before sending: only the rows this run inserted are sent, so
  // overlapping runs never send the same reminder twice. A failed send is
  // skipped rather than repeated.
  const { data: claimed, error: recordError } = await db
    .from('lesson_reminders_sent')
    .upsert(due.map(({ booking, kind }) => ({ booking_id: booking.id, kind })), { ignoreDuplicates: true })
    .select('booking_id, kind');
  if (recordError) {
    console.error('send-lesson-reminders: claim failed', recordError.code);
    return new Response(null, { status: 500 });
  }
  const claimedKeys = new Set((claimed ?? []).map((c) => c.booking_id + ':' + c.kind));
  const toSend = due.filter(({ booking, kind }) => claimedKeys.has(booking.id + ':' + kind));

  const messages = buildMessages(toSend, members, tokensByUser);
  const stale: string[] = [];
  for (const part of chunk(messages)) {
    const tickets = await sendChunk(part);
    tickets.forEach((ticket, i) => {
      if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') stale.push(part[i].to);
    });
  }
  if (stale.length > 0) await db.from('push_tokens').delete().in('token', stale);

  return Response.json({ sent: messages.length, removed: stale.length });
});
