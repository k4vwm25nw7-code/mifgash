// Supabase Edge Function (Deno): emails a tutor when a family deletion
// cancelled its lesson (outbox tutor_cancel_emails, filled by
// delete_my_account). Scheduled every 10 minutes (migration 0024). It does
// nothing unless NOTICE_EMAIL_ENABLED is 'true' and the x-cron-secret header
// equals CRON_SECRET. Sends through Gmail SMTP on port 465 (implicit TLS;
// Edge blocks 25 and 587) with SMTP_USER / SMTP_PASS.
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

import { buildCancelEmail, deliverable } from './notices.ts';

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response(null, { status: 403 });
  if (Deno.env.get('NOTICE_EMAIL_ENABLED') !== 'true') return new Response(null, { status: 204 });
  const user = Deno.env.get('SMTP_USER');
  const pass = Deno.env.get('SMTP_PASS');
  if (!user || !pass) return new Response('smtp not configured', { status: 500 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Claim before sending: overlapping runs never send the same notice twice.
  // A failed send is not retried (same as the lesson reminders).
  const { data: claimed, error: claimError } = await db
    .from('tutor_cancel_emails')
    .update({ claimed_at: new Date().toISOString() })
    .is('claimed_at', null)
    .select('booking_id');
  if (claimError) return new Response(claimError.message, { status: 500 });
  if (!claimed || claimed.length === 0) return Response.json({ sent: 0 });

  const { data: bookings, error: bookingError } = await db
    .from('bookings')
    .select('id, tutor_id, starts_at, tutors(display_name), lesson_types(name)')
    .in('id', claimed.map((c) => c.booking_id));
  if (bookingError) return new Response(bookingError.message, { status: 500 });

  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass },
  });

  let sent = 0;
  for (const b of bookings ?? []) {
    if (!b.tutor_id) continue;
    const { data: tutorUser } = await db.auth.admin.getUserById(b.tutor_id);
    const to = tutorUser?.user?.email;
    if (!deliverable(to)) continue;
    const { subject, text } = buildCancelEmail({
      // deno-lint-ignore no-explicit-any
      tutorName: (b.tutors as any)?.display_name ?? '',
      startsAt: b.starts_at,
      // deno-lint-ignore no-explicit-any
      lessonName: (b.lesson_types as any)?.name ?? '',
    });
    try {
      await transport.sendMail({ from: `מפגש <${user}>`, to, subject, text });
    } catch {
      continue;
    }
    sent++;
    await db.from('tutor_cancel_emails').update({ sent_at: new Date().toISOString() }).eq('booking_id', b.id);
  }
  return Response.json({ sent });
});
